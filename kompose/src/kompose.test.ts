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

import { request } from '@kinvolk/headlamp-plugin/lib/ApiProxy';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readKomposeOutput } from './kompose';

vi.mock('@kinvolk/headlamp-plugin/lib/ApiProxy', () => ({ request: vi.fn() }));

const pod = {
  cluster: 'cluster-b',
  getName: () => 'kompose-test',
  getNamespace: () => 'headlamp-tools',
  status: { phase: 'Succeeded' },
};

beforeEach(() => {
  vi.mocked(request).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

it('waits for the conversion pod to finish before requesting logs', async () => {
  const running = { ...pod, status: { phase: 'Running' } };
  expect(readKomposeOutput(running, new AbortController().signal)).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it('reads completed logs as plain text from the pod cluster', async () => {
  const signal = new AbortController().signal;
  const output = 'apiVersion: v1\nkind: ConfigMap\n';
  vi.mocked(request).mockResolvedValue(
    new Response(`KOMPOSE_OUTPUT=${btoa(output)}__ENDOUTPUT__\n`)
  );

  await expect(readKomposeOutput(pod, signal)).resolves.toEqual({ data: output, isError: false });
  expect(request).toHaveBeenCalledWith(
    '/api/v1/namespaces/headlamp-tools/pods/kompose-test/log?container=kompose',
    { cluster: 'cluster-b', isJSON: false, signal: expect.any(AbortSignal) }
  );
});

it('retains conversion errors from a failed pod', async () => {
  vi.mocked(request).mockResolvedValue(new Response('KOMPOSE_ERROR=invalid compose__ENDERROR__\n'));
  const failed = { ...pod, status: { phase: 'Failed' } };
  await expect(readKomposeOutput(failed, new AbortController().signal)).resolves.toEqual({
    data: 'invalid compose',
    isError: true,
  });
});

it.each(['headers', 'body'])(
  'times out stalled log %s without aborting the conversion signal',
  async stalledPart => {
    vi.useFakeTimers();
    const { signal } = new AbortController();
    vi.mocked(request).mockImplementation(async (_path, options) => {
      const waitForAbort = () =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(new Error('Request timed-out')), {
            once: true,
          });
        });
      return stalledPart === 'body' ? { text: waitForAbort } : waitForAbort();
    });

    const result = readKomposeOutput(pod, signal).catch(error => error);
    await vi.advanceTimersByTimeAsync(120_000);

    expect(vi.mocked(request).mock.calls[0][1].signal.aborted).toBe(true);
    expect(signal.aborted).toBe(false);
    expect(await result).toMatchObject({ message: 'Timed out fetching Kompose logs' });
  }
);

it('aborts the log request when the conversion is cancelled and clears its timeout', async () => {
  vi.useFakeTimers();
  const conversion = new AbortController();
  vi.mocked(request).mockImplementation((_path, options) => {
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    });
  });

  const pendingOutput = readKomposeOutput(pod, conversion.signal);
  const requestSignal = vi.mocked(request).mock.calls[0][1].signal;
  expect(requestSignal).not.toBe(conversion.signal);
  conversion.abort();

  expect(requestSignal.aborted).toBe(true);
  await expect(pendingOutput).rejects.toMatchObject({ name: 'AbortError' });
  expect(vi.getTimerCount()).toBe(0);
});
