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

import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';

/** Only log targets. BackupContents is left out on purpose (see #1238, I1). */
export type VeleroLogKind = 'BackupLog' | 'RestoreLog';

interface DownloadRequestObject {
  metadata?: { name?: string };
  status?: { phase?: string; downloadURL?: string };
}

/** Calls the plugin needs from the API server and the network. Swapped out in tests. */
export interface DownloadRequestClient {
  create(path: string, body: object): Promise<DownloadRequestObject>;
  get(path: string): Promise<DownloadRequestObject>;
  remove(path: string): Promise<unknown>;
  download(url: string): Promise<Uint8Array>;
  sleep(ms: number): Promise<void>;
}

/** The DownloadRequest was processed, but the browser could not fetch the file. */
export class LogDownloadError extends Error {
  constructor(message: string, public readonly downloadURL: string) {
    super(message);
    this.name = 'LogDownloadError';
  }
}

export function downloadRequestsPath(namespace: string): string {
  return `/apis/velero.io/v1/namespaces/${namespace}/downloadrequests`;
}

export function buildDownloadRequest(kind: VeleroLogKind, name: string, namespace: string) {
  return {
    apiVersion: 'velero.io/v1',
    kind: 'DownloadRequest',
    metadata: {
      // Same shape as the CLI: <name>-<random suffix>.
      generateName: `${name}-`.slice(0, 58),
      namespace,
    },
    spec: { target: { kind, name } },
  };
}

/** The CLI command that gives the same output, shown as a fallback. */
export function veleroLogsCommand(kind: VeleroLogKind, name: string, namespace: string): string {
  const resource = kind === 'BackupLog' ? 'backup' : 'restore';
  const ns = namespace === 'velero' ? '' : ` -n ${namespace}`;
  return `velero ${resource} logs ${name}${ns}`;
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

/**
 * Velero stores logs gzipped. Some object stores send Content-Encoding: gzip, in which
 * case the browser has already unpacked them, so only gunzip when the magic bytes are there.
 */
export async function decodeLogBytes(bytes: Uint8Array): Promise<string> {
  if (!isGzip(bytes)) {
    return new TextDecoder().decode(bytes);
  }
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  const stream = source.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

export interface FetchLogsOptions {
  kind: VeleroLogKind;
  name: string;
  namespace: string;
  timeoutMs?: number;
  pollMs?: number;
}

/**
 * Does what `velero backup logs` does: create a DownloadRequest, wait for Velero to
 * fill in a signed URL, download the file, then delete the DownloadRequest.
 */
export async function fetchVeleroLogs(
  client: DownloadRequestClient,
  { kind, name, namespace, timeoutMs = 30000, pollMs = 1000 }: FetchLogsOptions
): Promise<string> {
  const base = downloadRequestsPath(namespace);
  const created = await client.create(base, buildDownloadRequest(kind, name, namespace));
  const requestName = created.metadata?.name;
  if (!requestName) {
    throw new Error('The API server did not return a name for the DownloadRequest.');
  }
  const path = `${base}/${requestName}`;

  try {
    let url = '';
    for (let waited = 0; ; waited += pollMs) {
      const current = await client.get(path);
      if (current.status?.phase === 'Processed' && current.status.downloadURL) {
        url = current.status.downloadURL;
        break;
      }
      if (waited >= timeoutMs) {
        throw new Error(
          'Timed out waiting for Velero to process the DownloadRequest. Check that the Velero server is running.'
        );
      }
      await client.sleep(pollMs);
    }

    let bytes: Uint8Array;
    try {
      bytes = await client.download(url);
    } catch (err) {
      throw new LogDownloadError(
        `Could not download the logs from object storage: ${(err as Error).message}`,
        url
      );
    }
    return await decodeLogBytes(bytes);
  } finally {
    // Velero cleans these up on expiry anyway, so a failed delete is not worth reporting.
    await client.remove(path).catch(() => undefined);
  }
}

/** Client backed by Headlamp's API proxy and the browser's fetch. */
export function apiProxyClient(cluster?: string): DownloadRequestClient {
  return {
    create: (path, body) => ApiProxy.post(path, body, false, { cluster }),
    get: path => ApiProxy.request(path, { method: 'GET', cluster }, false),
    remove: path => ApiProxy.remove(path, { cluster }),
    download: async url => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return new Uint8Array(await response.arrayBuffer());
    },
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  };
}
