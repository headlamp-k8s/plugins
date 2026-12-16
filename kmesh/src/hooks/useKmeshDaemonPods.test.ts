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

import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useKmeshDaemonPods } from './useKmeshDaemonPods';

const mockRequest = vi.fn();
const mockUseCluster = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: {
    request: (...args: unknown[]) => mockRequest(...args),
  },
  K8s: {
    useCluster: () => mockUseCluster(),
  },
}));

describe('useKmeshDaemonPods', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes the active cluster to ApiProxy.request', async () => {
    mockUseCluster.mockReturnValue('cluster-b');
    mockRequest.mockResolvedValue({
      items: [
        {
          metadata: { name: 'kmesh-1', namespace: 'kmesh-system' },
          spec: { nodeName: 'node-1' },
          status: {
            phase: 'Running',
            podIP: '10.0.0.5',
            conditions: [{ type: 'Ready', status: 'True' }],
          },
        },
      ],
    });

    const { result } = renderHook(() => useKmeshDaemonPods());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(mockRequest).toHaveBeenCalledWith(
      '/api/v1/namespaces/kmesh-system/pods?labelSelector=app%3Dkmesh',
      { cluster: 'cluster-b' }
    );
    expect(result.current.readyPod?.name).toBe('kmesh-1');
  });
});
