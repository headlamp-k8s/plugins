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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { apiVersion, useDiscovery } from './discovery';
import { describeExperiment, Experiment, kinds, ResourceName, resourceNames } from './experiments';

export const listRoute = 'chaos-mesh-experiments';
export const listPath = '/chaos-mesh/experiments';

export class ExperimentResource extends K8s.cluster.KubeObject<
  Experiment & { metadata: K8s.cluster.KubeMetadata }
> {
  static apiVersion = apiVersion;
  static isNamespaced = true;

  static get listRoute() {
    return listRoute;
  }

  static get detailsRoute() {
    return `chaos-mesh-${this.apiName}`;
  }

  private observation?: ReturnType<typeof describeExperiment>;

  get summary() {
    return (this.observation ??= describeExperiment(this.jsonData));
  }
}

function resource(apiName: ResourceName) {
  return class extends ExperimentResource {
    static kind = kinds[apiName];
    static apiName = apiName;
  };
}

const byName = Object.fromEntries(resourceNames.map(name => [name, resource(name)])) as Record<
  ResourceName,
  ReturnType<typeof resource>
>;
export const resources = Object.values(byName);

type Discovery = ReturnType<typeof useDiscovery>;

type ListResult = ReturnType<typeof ExperimentResource.useList>;

// Headlamp uses null placeholder data while resolving a watch. React Query
// can report isLoading=false before the first snapshot has arrived.
export function awaitingSnapshot(
  result: Pick<ListResult, 'items' | 'isFetching' | 'isLoading' | 'hasCompleteSnapshot'>
) {
  return (
    result.isLoading ||
    (result.isFetching && (result.items === null || result.hasCompleteSnapshot === false))
  );
}

export function incompleteList(result: Pick<ListResult, 'isError' | 'isPartial' | 'watchErrors'>) {
  return result.isError || result.isPartial || !!result.watchErrors?.length;
}

function useKind(name: ResourceName, discovery: Discovery, namespace?: string[]) {
  const Resource = byName[name];
  // An empty cluster list creates no requests, even on partially installed clusters.
  const clusters = discovery.clustersFor(name);
  const result = Resource.useList({ clusters, namespace });
  return {
    // The generic CRD browser can populate the same query key. Restore the
    // plugin's route and summary getters without changing the shared cache.
    items: (result.items ?? []).map(item => {
      const { jsonData, cluster } = item;
      return item instanceof Resource ? item : new Resource(jsonData, cluster);
    }),
    loading: awaitingSnapshot(result),
    stale: result.isPartial || !!result.watchErrors?.length,
    failures: (result.errors ?? []).map(error =>
      [Resource.kind, error.cluster, error.namespace, error.status].filter(Boolean).join(' · ')
    ),
  };
}

export function useExperiments(discovery: Discovery, namespace?: string[]) {
  // Keep hook order independent of which CRDs each cluster serves.
  const lists = [
    useKind('podchaos', discovery, namespace),
    useKind('networkchaos', discovery, namespace),
    useKind('iochaos', discovery, namespace),
    useKind('stresschaos', discovery, namespace),
    useKind('timechaos', discovery, namespace),
    useKind('dnschaos', discovery, namespace),
    useKind('httpchaos', discovery, namespace),
    useKind('schedules', discovery, namespace),
    useKind('workflows', discovery, namespace),
  ];
  return {
    items: lists.flatMap(list => list.items),
    loading: discovery.loading || lists.some(list => list.loading),
    failures: lists.flatMap(list => list.failures),
    stale: lists.some(list => list.stale),
  };
}
