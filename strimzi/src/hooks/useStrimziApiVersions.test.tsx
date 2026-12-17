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

import { act, renderHook, waitFor } from '@testing-library/react';
import { ApiProxy, K8s } from '@kinvolk/headlamp-plugin/lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetStrimziApiVersionCache } from '../utils/strimziApiVersion';
import { useStrimziApiVersions } from './useStrimziApiVersions';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request: vi.fn() },
  K8s: { useCluster: vi.fn() },
  Utils: { getCluster: vi.fn(() => null) },
}));

const mockRequest = ApiProxy.request as ReturnType<typeof vi.fn>;
const mockUseCluster = K8s.useCluster as ReturnType<typeof vi.fn>;

function groups(kafkaVersion: string) {
  return {
    groups: [
      {
        name: 'kafka.strimzi.io',
        versions: [{ version: kafkaVersion }],
        preferredVersion: { version: kafkaVersion },
      },
    ],
  };
}

beforeEach(() => {
  _resetStrimziApiVersionCache();
  vi.clearAllMocks();
});

describe('useStrimziApiVersions', () => {
  it('never returns the previous cluster versions after a cluster switch', async () => {
    const discovery: Record<string, ReturnType<typeof groups>> = {
      'cluster-a': groups('v1'),
      'cluster-b': groups('v1beta2'),
    };
    let resolveB: () => void = () => {};
    mockRequest.mockImplementation((_path: string, params: { cluster: string }) =>
      params.cluster === 'cluster-b'
        ? new Promise(resolve => {
            resolveB = () => resolve(discovery['cluster-b']);
          })
        : Promise.resolve(discovery[params.cluster])
    );

    // Every value the hook returns, with the cluster it was rendered for.
    const renders: Array<{ cluster: string; kafka: string }> = [];
    mockUseCluster.mockReturnValue('cluster-a');
    const { result, rerender } = renderHook(() => {
      const versions = useStrimziApiVersions();
      renders.push({ cluster: mockUseCluster(), kafka: versions.kafka });
      return versions;
    });
    await waitFor(() => expect(result.current.kafka).toBe('v1'));

    mockUseCluster.mockReturnValue('cluster-b');
    rerender();
    // While cluster-b is still being probed, the hook reports pending versions
    // instead of cluster-a's v1.
    expect(result.current.ready).toBe(false);
    expect(result.current.kafka).not.toBe('v1');

    await act(async () => resolveB());
    expect(result.current.ready).toBe(true);
    expect(result.current.kafka).toBe('v1beta2');
    expect(renders.filter(r => r.cluster === 'cluster-b' && r.kafka === 'v1')).toEqual([]);
  });
});
