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
import { Link } from '@kinvolk/headlamp-plugin/lib/components/common';
import type {
  GraphNode,
  GraphSource,
} from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import type { FilterState } from '@kinvolk/headlamp-plugin/lib/redux/filterSlice';
import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { clusterSelection, useExtensionDiscovery } from '../extensionDiscovery';
import { Sandbox, SandboxClaim, SandboxTemplate, SandboxWarmPool } from '../resources';
import { buildSandboxEdges } from './relationships';

const noClusters: string[] = [];

function SandboxMapDetails({ node }: { node: GraphNode }) {
  const resource = node.kubeObject;
  if (!resource) return null;
  return (
    <div>
      <div>{resource.kind}</div>
      <Link kubeObject={resource}>{resource.metadata.name}</Link>
      <div>{resource.metadata.namespace}</div>
    </div>
  );
}

function useMapData() {
  const selection = clusterSelection(K8s.useSelectedClusters());
  const clusters = useMemo(() => (selection ? selection.split('+') : noClusters), [selection]);
  const selectedNamespaces = useSelector(
    ({ filter }: { filter: FilterState }) => filter.namespaces
  );
  const namespace = useMemo(
    () => (selectedNamespaces.size > 0 ? [...selectedNamespaces] : undefined),
    [selectedNamespaces]
  );
  const available = useExtensionDiscovery(selection)?.resources;

  const [sandboxes] = Sandbox.useList({ clusters, namespace });
  const [claims] = SandboxClaim.useList({
    clusters: available?.has(SandboxClaim.apiName) ? clusters : noClusters,
    namespace,
  });
  const [pools] = SandboxWarmPool.useList({
    clusters: available?.has(SandboxWarmPool.apiName) ? clusters : noClusters,
    namespace,
  });
  const [templates] = SandboxTemplate.useList({
    clusters: available?.has(SandboxTemplate.apiName) ? clusters : noClusters,
    namespace,
  });

  return useMemo(() => {
    const visible = (resource: KubeObject) =>
      clusters.includes(resource.cluster) &&
      (!namespace || namespace.includes(resource.metadata.namespace ?? ''));
    const visibleSandboxes = sandboxes?.filter(visible) ?? [];
    const visibleClaims = available?.has(SandboxClaim.apiName) ? claims?.filter(visible) ?? [] : [];
    const visiblePools = available?.has(SandboxWarmPool.apiName)
      ? pools?.filter(visible) ?? []
      : [];
    const visibleTemplates = available?.has(SandboxTemplate.apiName)
      ? templates?.filter(visible) ?? []
      : [];

    return {
      nodes: [...visibleSandboxes, ...visibleClaims, ...visiblePools, ...visibleTemplates].map(
        kubeObject => ({
          id: kubeObject.metadata.uid,
          kubeObject,
          detailsComponent: SandboxMapDetails,
        })
      ),
      edges: buildSandboxEdges(visibleSandboxes, visibleClaims, visiblePools, visibleTemplates),
    };
  }, [available, claims, clusters, namespace, pools, sandboxes, templates]);
}

export const agentSandboxMapSource = {
  id: 'agent-sandbox',
  label: 'Agent Sandbox',
  isEnabledByDefault: false,
  useData: useMapData,
} satisfies GraphSource;
