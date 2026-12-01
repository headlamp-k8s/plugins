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

const { clusterRequest, request } = vi.hoisted(() => ({
  clusterRequest: vi.fn(),
  request: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/ApiProxy', () => ({ clusterRequest, request }));

import { isKueueInstalled } from './kueueInstallation';

describe('isKueueInstalled', () => {
  beforeEach(() => {
    clusterRequest.mockReset();
    request.mockReset();
  });

  it('checks API group discovery for the selected cluster', async () => {
    clusterRequest.mockResolvedValue({});

    await expect(isKueueInstalled('dev')).resolves.toBe(true);
    expect(clusterRequest).toHaveBeenCalledWith('/apis/kueue.x-k8s.io', { cluster: 'dev' });
  });

  it('asks the current cluster when none is given', async () => {
    request.mockResolvedValue({});

    await expect(isKueueInstalled()).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith('/apis/kueue.x-k8s.io');
    expect(clusterRequest).not.toHaveBeenCalled();
  });

  it('reports Kueue absent only when API discovery returns 404', async () => {
    clusterRequest.mockRejectedValue({ status: 404 });

    await expect(isKueueInstalled('dev')).resolves.toBe(false);
  });

  it('keeps the page available for non-404 discovery errors', async () => {
    clusterRequest.mockRejectedValue({ status: 403 });

    await expect(isKueueInstalled('dev')).resolves.toBe(true);
  });

  it('does not mistake a transport error for an absent installation', async () => {
    clusterRequest.mockRejectedValue(new Error('network unavailable'));

    await expect(isKueueInstalled('dev')).resolves.toBe(true);
  });
});
