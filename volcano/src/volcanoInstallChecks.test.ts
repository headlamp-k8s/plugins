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
import { isVolcanoNamespaceQueueInstalled } from './volcanoInstallChecks';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request: vi.fn() },
}));

vi.mock('./resources/namespacequeue', () => ({
  VolcanoNamespaceQueue: { apiName: 'namespacequeues' },
}));

const requestMock = vi.mocked(ApiProxy.request);

describe('isVolcanoNamespaceQueueInstalled', () => {
  beforeEach(() => {
    requestMock.mockReset();
  });

  it('returns true when the scheduling API group serves namespacequeues', async () => {
    requestMock.mockResolvedValue({
      resources: [{ name: 'queues' }, { name: 'namespacequeues' }],
    });

    await expect(isVolcanoNamespaceQueueInstalled()).resolves.toBe(true);
    expect(requestMock).toHaveBeenCalledWith('/apis/scheduling.volcano.sh/v1beta1', {
      method: 'GET',
    });
  });

  it('probes the requested cluster', async () => {
    requestMock.mockResolvedValue({ resources: [{ name: 'namespacequeues' }] });

    await expect(isVolcanoNamespaceQueueInstalled('cluster-b')).resolves.toBe(true);
    expect(requestMock).toHaveBeenCalledWith('/apis/scheduling.volcano.sh/v1beta1', {
      method: 'GET',
      cluster: 'cluster-b',
    });
  });

  it('returns false when the group is installed but namespacequeues is not served', async () => {
    requestMock.mockResolvedValue({ resources: [{ name: 'queues' }, { name: 'podgroups' }] });

    await expect(isVolcanoNamespaceQueueInstalled()).resolves.toBe(false);
  });

  it('returns false when the request fails', async () => {
    requestMock.mockRejectedValue(new Error('404 page not found'));

    await expect(isVolcanoNamespaceQueueInstalled()).resolves.toBe(false);
  });
});
