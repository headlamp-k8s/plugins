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

/**
 * @vitest-environment jsdom
 */
import { request } from '@kinvolk/headlamp-plugin/lib/ApiProxy';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchPendingWorkloads,
  pendingWorkloadsRefreshMs,
  resetVisibilityVersionCache,
  usePendingWorkloads,
} from './kueueVisibility';

vi.mock('@kinvolk/headlamp-plugin/lib/ApiProxy', () => ({ request: vi.fn() }));

const mockedRequest = vi.mocked(request);

describe('fetchPendingWorkloads', () => {
  beforeEach(() => {
    mockedRequest.mockReset();
    resetVisibilityVersionCache();
  });

  it('reads v1beta2 and caches it per cluster', async () => {
    mockedRequest
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'a' } }] })
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'b' } }] });

    expect(await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads')).toEqual([
      { metadata: { name: 'a' } },
    ]);
    expect(mockedRequest).toHaveBeenCalledWith(
      '/apis/visibility.kueue.x-k8s.io/v1beta2/clusterqueues/cq/pendingworkloads?limit=1000&offset=0',
      {},
      false
    );

    expect(await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads')).toEqual([
      { metadata: { name: 'b' } },
    ]);
    expect(mockedRequest).toHaveBeenLastCalledWith(
      '/apis/visibility.kueue.x-k8s.io/v1beta2/clusterqueues/cq/pendingworkloads?limit=1000&offset=0',
      {},
      false
    );
    expect(mockedRequest).toHaveBeenCalledTimes(2);
  });

  it('falls back from v1beta2 404 to v1beta1 and caches v1beta1', async () => {
    mockedRequest
      .mockRejectedValueOnce({ status: 404 })
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'legacy-a' } }] })
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'legacy-b' } }] });

    expect(await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads', 'old')).toEqual([
      { metadata: { name: 'legacy-a' } },
    ]);
    expect(mockedRequest).toHaveBeenNthCalledWith(
      1,
      '/apis/visibility.kueue.x-k8s.io/v1beta2/clusterqueues/cq/pendingworkloads?limit=1000&offset=0',
      { cluster: 'old' },
      false
    );
    expect(mockedRequest).toHaveBeenNthCalledWith(
      2,
      '/apis/visibility.kueue.x-k8s.io/v1beta1/clusterqueues/cq/pendingworkloads?limit=1000&offset=0',
      { cluster: 'old' },
      false
    );

    // Subsequent calls use the cached v1beta1 directly without probing v1beta2.
    expect(await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads', 'old')).toEqual([
      { metadata: { name: 'legacy-b' } },
    ]);
    expect(mockedRequest).toHaveBeenCalledTimes(3);
    expect(mockedRequest).toHaveBeenNthCalledWith(
      3,
      '/apis/visibility.kueue.x-k8s.io/v1beta1/clusterqueues/cq/pendingworkloads?limit=1000&offset=0',
      { cluster: 'old' },
      false
    );
  });

  it('isolates version cache between clusters', async () => {
    // Cluster A falls back to v1beta1.
    mockedRequest
      .mockRejectedValueOnce({ status: 404 })
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'from-a' } }] })
      // Cluster B still starts with v1beta2 and succeeds.
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'from-b' } }] });

    expect(await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads', 'cluster-a')).toEqual([
      { metadata: { name: 'from-a' } },
    ]);
    expect(await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads', 'cluster-b')).toEqual([
      { metadata: { name: 'from-b' } },
    ]);

    expect(mockedRequest).toHaveBeenNthCalledWith(
      3,
      '/apis/visibility.kueue.x-k8s.io/v1beta2/clusterqueues/cq/pendingworkloads?limit=1000&offset=0',
      { cluster: 'cluster-b' },
      false
    );
  });

  it('returns null without falling back on 403', async () => {
    mockedRequest.mockRejectedValueOnce({ status: 403 });

    expect(await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads', 'locked')).toBeNull();
    expect(mockedRequest).toHaveBeenCalledTimes(1);
    expect(mockedRequest).toHaveBeenCalledWith(
      '/apis/visibility.kueue.x-k8s.io/v1beta2/clusterqueues/cq/pendingworkloads?limit=1000&offset=0',
      { cluster: 'locked' },
      false
    );
  });

  it('follows offset pages and asks the given cluster', async () => {
    const fullPage = Array.from({ length: 1000 }, (_, i) => ({ metadata: { name: `w${i}` } }));
    mockedRequest
      .mockResolvedValueOnce({ items: fullPage })
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'last' } }] });

    const items = await fetchPendingWorkloads('clusterqueues/cq/pendingworkloads', 'other');
    expect(items).toHaveLength(1001);
    expect(mockedRequest).toHaveBeenLastCalledWith(
      '/apis/visibility.kueue.x-k8s.io/v1beta2/clusterqueues/cq/pendingworkloads?limit=1000&offset=1000',
      { cluster: 'other' },
      false
    );
  });
});

describe('usePendingWorkloads', () => {
  beforeEach(() => {
    mockedRequest.mockReset();
    resetVisibilityVersionCache();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shares one request between components asking for the same list', async () => {
    mockedRequest.mockResolvedValue({ items: [{ metadata: { name: 'a' } }] });
    const path = 'namespaces/ns/localqueues/lq/pendingworkloads';

    const first = renderHook(() => usePendingWorkloads(path));
    const second = renderHook(() => usePendingWorkloads(path));
    await waitFor(() => expect(second.result.current).toHaveLength(1));
    expect(first.result.current).toHaveLength(1);
    expect(mockedRequest).toHaveBeenCalledTimes(1);

    // A component mounting after the first load gets the list without a new request.
    const third = renderHook(() => usePendingWorkloads(path));
    expect(third.result.current).toHaveLength(1);
    expect(mockedRequest).toHaveBeenCalledTimes(1);

    first.unmount();
    second.unmount();
    third.unmount();
  });

  it('stops polling after permanent 404 from both versions', async () => {
    vi.useFakeTimers();
    mockedRequest.mockRejectedValue({ status: 404 });

    const hook = renderHook(() =>
      usePendingWorkloads('clusterqueues/missing/pendingworkloads', 'no-vis')
    );

    // Flush the v1beta2 -> v1beta1 probe promises.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockedRequest).toHaveBeenCalledTimes(2);
    expect(hook.result.current).toBeNull();

    // Advancing past multiple refresh intervals must not retry.
    await act(async () => {
      vi.advanceTimersByTime(pendingWorkloadsRefreshMs * 3);
      await Promise.resolve();
    });
    expect(mockedRequest).toHaveBeenCalledTimes(2);

    hook.unmount();
  });

  it('stops polling after permanent 403', async () => {
    vi.useFakeTimers();
    mockedRequest.mockRejectedValue({ status: 403 });

    const hook = renderHook(() =>
      usePendingWorkloads('clusterqueues/forbidden/pendingworkloads', 'rbac-denied')
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(mockedRequest).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(pendingWorkloadsRefreshMs * 3);
      await Promise.resolve();
    });
    expect(mockedRequest).toHaveBeenCalledTimes(1);

    hook.unmount();
  });

  it('keeps polling after a transient error', async () => {
    vi.useFakeTimers();
    mockedRequest
      .mockRejectedValueOnce({ status: 500 })
      .mockResolvedValueOnce({ items: [{ metadata: { name: 'recovered' } }] });

    const hook = renderHook(() =>
      usePendingWorkloads('clusterqueues/flaky/pendingworkloads', 'transient-cluster')
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(mockedRequest).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(pendingWorkloadsRefreshMs);
      await Promise.resolve();
    });
    expect(mockedRequest).toHaveBeenCalledTimes(2);
    expect(hook.result.current).toEqual([{ metadata: { name: 'recovered' } }]);

    hook.unmount();
  });
});
