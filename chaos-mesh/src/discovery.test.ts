/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDiscovery } from './discovery';

const request = vi.hoisted(() => vi.fn());
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ ApiProxy: { request } }));

it('discovers namespaced experiments without listing CRDs or treating subresources as kinds', async () => {
  request.mockResolvedValueOnce({
    resources: [
      { name: 'podchaos', kind: 'PodChaos', namespaced: true },
      { name: 'workflows/status', kind: 'Workflow', namespaced: true },
      { name: 'schedules', kind: 'Schedule', namespaced: false },
    ],
  });
  const { result } = renderHook(() => useDiscovery(['lab']));
  await waitFor(() => expect(result.current.clustersFor('podchaos')).toEqual(['lab']));
  expect(result.current.clustersFor('workflows')).toEqual([]);
  expect(result.current.clustersFor('schedules')).toEqual([]);
  expect(request).toHaveBeenCalledWith('/apis/chaos-mesh.org/v1alpha1', { cluster: 'lab' }, false);
});

it('isolates cluster results and distinguishes a missing API from a forbidden request', async () => {
  request
    .mockRejectedValueOnce({ status: 404 })
    .mockRejectedValueOnce({ status: 403 })
    .mockResolvedValueOnce({
      resources: [{ name: 'schedules', kind: 'Schedule', namespaced: true }],
    });
  const { result, rerender } = renderHook((clusters: string[]) => useDiscovery(clusters), {
    initialProps: ['empty', 'restricted', 'active'],
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.unavailable).toEqual(['restricted']);
  expect(result.current.clustersFor('schedules')).toEqual(['active']);
  rerender(['empty']);
  expect(result.current.installed).toBe(false);
  expect(result.current.unavailable).toEqual([]);
});
