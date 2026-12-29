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

import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import { QueryClient, useQueries } from '@tanstack/react-query';
import { kinds, type ResourceName } from './experiments';

export const apiVersion = 'chaos-mesh.org/v1alpha1';
const client = new QueryClient();

async function discover(cluster: string) {
  try {
    // API discovery does not require permission to read the CRDs themselves.
    const { resources }: { resources: { name: string; kind: string; namespaced: boolean }[] } =
      await ApiProxy.request(`/apis/${apiVersion}`, { cluster }, false);
    return (Object.keys(kinds) as ResourceName[]).filter(name =>
      resources.some(r => r.namespaced && r.name === name && r.kind === kinds[name])
    );
  } catch (error) {
    if ((error as { status?: number })?.status === 404) return [];
    throw error;
  }
}

function queryFor(cluster: string) {
  return {
    queryKey: [apiVersion, cluster],
    queryFn: () => discover(cluster),
    staleTime: 30000,
    refetchInterval: 60000,
    retry: false,
  };
}

// Sidebar filters are synchronous. Share the page queries and defer requests
// until after render. Throttle errors too, including denied API discovery.
export function sidebarInstalled(clusters: string[]) {
  let installed = false;
  for (const cluster of clusters) {
    const query = queryFor(cluster);
    const state = client.getQueryState<ResourceName[]>(query.queryKey);
    if (
      !state ||
      (state.fetchStatus === 'idle' &&
        Date.now() - Math.max(state.dataUpdatedAt, state.errorUpdatedAt) >= query.staleTime)
    ) {
      queueMicrotask(() => void client.prefetchQuery(query));
    }
    if (state?.status === 'success' && state.data?.length) installed = true;
  }
  return installed;
}

export function onDiscoveryChange(refresh: () => void) {
  return client.getQueryCache().subscribe(event => {
    if (event.type === 'updated' && ['success', 'error'].includes(event.action.type)) refresh();
  });
}

export function useDiscovery(clusters: string[]) {
  const results = useQueries({ queries: clusters.map(queryFor) }, client);
  return {
    loading: results.some(result => result.isPending),
    unavailable: clusters.filter((_, i) => results[i].isError),
    installed: results.some(result => !result.isError && result.data?.length),
    clustersFor: (name: ResourceName) =>
      clusters.filter((_, i) => !results[i].isError && results[i].data?.includes(name)),
  };
}
