/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { gzipSync } from 'node:zlib';
import { describe, expect, test, vi } from 'vitest';
import {
  buildDownloadRequest,
  decodeLogBytes,
  DownloadRequestClient,
  fetchVeleroLogs,
  LogDownloadError,
  veleroLogsCommand,
} from './downloadRequest';

const BASE = '/apis/velero.io/v1/namespaces/velero/downloadrequests';
const LOG = 'time="2026-12-20" level=info msg="Backup completed"\n';

function fakeClient(overrides: Partial<DownloadRequestClient> = {}) {
  const client: DownloadRequestClient = {
    create: vi.fn(async () => ({ metadata: { name: 'nightly-abc12' } })),
    get: vi.fn(async () => ({
      status: { phase: 'Processed', downloadURL: 'http://minio/bucket/log.gz' },
    })),
    remove: vi.fn(async () => ({})),
    download: vi.fn(async () => new Uint8Array(gzipSync(LOG))),
    sleep: vi.fn(async () => undefined),
    ...overrides,
  };
  return client;
}

describe('buildDownloadRequest', () => {
  test('targets the log of the named backup', () => {
    const body = buildDownloadRequest('BackupLog', 'nightly', 'velero');
    expect(body.kind).toBe('DownloadRequest');
    expect(body.metadata).toEqual({ generateName: 'nightly-', namespace: 'velero' });
    expect(body.spec).toEqual({ target: { kind: 'BackupLog', name: 'nightly' } });
  });

  test('keeps generateName short enough for the random suffix', () => {
    const body = buildDownloadRequest('RestoreLog', 'r'.repeat(80), 'velero');
    expect(body.metadata.generateName.length).toBeLessThanOrEqual(58);
  });
});

describe('veleroLogsCommand', () => {
  test('leaves out -n for the default namespace', () => {
    expect(veleroLogsCommand('BackupLog', 'nightly', 'velero')).toBe('velero backup logs nightly');
  });

  test('adds -n for other namespaces', () => {
    expect(veleroLogsCommand('RestoreLog', 'r1', 'backup-system')).toBe(
      'velero restore logs r1 -n backup-system'
    );
  });
});

describe('decodeLogBytes', () => {
  test('gunzips gzipped logs', async () => {
    expect(await decodeLogBytes(new Uint8Array(gzipSync(LOG)))).toBe(LOG);
  });

  test('returns plain text as is', async () => {
    expect(await decodeLogBytes(new TextEncoder().encode(LOG))).toBe(LOG);
  });
});

describe('fetchVeleroLogs', () => {
  test('creates, polls, downloads and then deletes the request', async () => {
    let calls = 0;
    const client = fakeClient({
      get: vi.fn(async () =>
        ++calls < 3
          ? { status: { phase: 'New' } }
          : { status: { phase: 'Processed', downloadURL: 'http://minio/bucket/log.gz' } }
      ),
    });

    const text = await fetchVeleroLogs(client, {
      kind: 'BackupLog',
      name: 'nightly',
      namespace: 'velero',
    });

    expect(text).toBe(LOG);
    expect(client.create).toHaveBeenCalledWith(BASE, expect.anything());
    expect(client.get).toHaveBeenCalledTimes(3);
    expect(client.sleep).toHaveBeenCalledTimes(2);
    expect(client.download).toHaveBeenCalledWith('http://minio/bucket/log.gz');
    expect(client.remove).toHaveBeenCalledWith(`${BASE}/nightly-abc12`);
  });

  test('times out when Velero never processes the request, and still cleans up', async () => {
    const client = fakeClient({ get: vi.fn(async () => ({ status: { phase: 'New' } })) });

    await expect(
      fetchVeleroLogs(client, {
        kind: 'BackupLog',
        name: 'nightly',
        namespace: 'velero',
        timeoutMs: 3000,
        pollMs: 1000,
      })
    ).rejects.toThrow(/Timed out/);
    expect(client.get).toHaveBeenCalledTimes(4);
    expect(client.download).not.toHaveBeenCalled();
    expect(client.remove).toHaveBeenCalledWith(`${BASE}/nightly-abc12`);
  });

  test('reports the URL when the browser cannot download the file', async () => {
    const client = fakeClient({
      download: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    });

    const result = fetchVeleroLogs(client, {
      kind: 'BackupLog',
      name: 'nightly',
      namespace: 'velero',
    });

    await expect(result).rejects.toBeInstanceOf(LogDownloadError);
    await expect(result).rejects.toMatchObject({ downloadURL: 'http://minio/bucket/log.gz' });
    expect(client.remove).toHaveBeenCalled();
  });

  test('does not hide the real error when the delete also fails', async () => {
    const client = fakeClient({
      get: vi.fn(async () => {
        throw new Error('forbidden');
      }),
      remove: vi.fn(async () => {
        throw new Error('also forbidden');
      }),
    });

    await expect(
      fetchVeleroLogs(client, { kind: 'RestoreLog', name: 'r1', namespace: 'velero' })
    ).rejects.toThrow('forbidden');
  });

  test('fails when create returns no name', async () => {
    const client = fakeClient({ create: vi.fn(async () => ({})) });

    await expect(
      fetchVeleroLogs(client, { kind: 'BackupLog', name: 'nightly', namespace: 'velero' })
    ).rejects.toThrow(/did not return a name/);
    expect(client.get).not.toHaveBeenCalled();
  });
});
