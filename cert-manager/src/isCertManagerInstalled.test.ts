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

import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request },
}));

import { probeCertManagerInstalled } from './isCertManagerInstalled';

/** Builds the ApiError shape Headlamp rejects with: an Error carrying `status`. */
function apiError(status?: number): Error {
  return Object.assign(new Error(`request failed: ${status}`), { status });
}

describe('probeCertManagerInstalled', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('reports installed when discovery succeeds', async () => {
    request.mockResolvedValue({ kind: 'APIResourceList', resources: [] });

    await expect(probeCertManagerInstalled()).resolves.toBe('installed');
    expect(request).toHaveBeenCalledWith('/apis/cert-manager.io/v1', { method: 'GET' });
  });

  it('reports absent only when discovery returns 404', async () => {
    request.mockRejectedValue(apiError(404));

    await expect(probeCertManagerInstalled()).resolves.toBe('absent');
  });

  it('reports unreachable when the request is denied', async () => {
    request.mockRejectedValue(apiError(403));

    await expect(probeCertManagerInstalled()).resolves.toBe('unreachable');
  });

  it('reports unreachable for the 502 Headlamp synthesises when fetch throws', async () => {
    request.mockRejectedValue(apiError(502));

    await expect(probeCertManagerInstalled()).resolves.toBe('unreachable');
  });

  it('reports unreachable for the 408 Headlamp synthesises on timeout', async () => {
    request.mockRejectedValue(apiError(408));

    await expect(probeCertManagerInstalled()).resolves.toBe('unreachable');
  });

  it('reports unreachable when the rejection carries no status', async () => {
    request.mockRejectedValue(new Error('network down'));

    await expect(probeCertManagerInstalled()).resolves.toBe('unreachable');
  });
});
