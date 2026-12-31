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

import { Icon } from '@iconify/react';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { Link, NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';
import {
  GraphEdge,
  GraphNode,
} from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import { KubeObject } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { useMemo } from 'react';
import { ResourceGraphDefinition } from '../resources/resourceGraphDefinition';
import { getSubResourceHealth } from '../resources/subResources';
import { kroRouteNames } from '../utils/kroRoutes';
import { useIsEmbeddedGraph } from './embeddedGraphContext';

const KRO_OWNED_SELECTOR = 'kro.run/owned=true';

/**
 * Inside an embedded detail-page graph this source contributes nothing:
 * the host mounts every registered source there too, and the embedded
 * sections already watch exactly the resources they show. Listing with
 * no clusters keeps the hook order fixed while issuing no requests, and
 * the shared empty result keeps the host from treating the source as
 * still loading.
 */
const NO_CLUSTERS: string[] = [];
const EMPTY_ELEMENTS: { nodes: GraphNode[]; edges: GraphEdge[] } = { nodes: [], edges: [] };

/**
 * Built-in kinds kro templates commonly create. The global map source
 * watches these with kro's ownership label; one static sub-source per
 * kind keeps every useData hook count fixed.
 */
const OWNED_KINDS = [
  'Deployment',
  'StatefulSet',
  'Service',
  'PersistentVolumeClaim',
  'ConfigMap',
  'Secret',
  'Job',
  'ServiceAccount',
  'Role',
  'RoleBinding',
] as const;

/**
 * Side-panel details for a synthesized kro instance node.
 *
 * @param props.node - The selected graph node; its data carries the
 *   instance coordinates reconstructed from kro's labels.
 * @returns A small info panel with a link to the instance view.
 */
export function InstanceNodeDetails(props: { node: GraphNode }) {
  const data = props.node.data ?? {};
  return (
    <SectionBox title={`${data.kind ?? 'Instance'}: ${data.name ?? ''}`}>
      <NameValueTable
        rows={[
          { name: 'Kind', value: data.kind ?? '-' },
          { name: 'Namespace', value: data.namespace ?? '-' },
          {
            name: 'Details',
            value:
              data.rgdName && data.name ? (
                data.namespace ? (
                  <Link
                    routeName={kroRouteNames.instanceDetail}
                    params={{ rgdName: data.rgdName, namespace: data.namespace, name: data.name }}
                    activeCluster={data.cluster}
                  >
                    Open instance view
                  </Link>
                ) : (
                  <Link
                    routeName={kroRouteNames.clusterInstanceDetail}
                    params={{ rgdName: data.rgdName, name: data.name }}
                    activeCluster={data.cluster}
                  >
                    Open instance view
                  </Link>
                )
              ) : (
                '-'
              ),
          },
        ]}
      />
    </SectionBox>
  );
}

/**
 * Synthesize graph elements for the kro instance owning an item, plus
 * the edges RGD -> instance -> item, purely from kro's ownership
 * labels. Instances are custom resources of dynamically generated CRDs,
 * so they cannot be listed with a fixed set of hooks — but every owned
 * resource carries enough labels to reconstruct its owner node.
 *
 * @param item - A kro-managed resource.
 * @returns Instance node + RGD->instance->item edges; empty when the
 *   item lacks kro's instance labels.
 * @see https://github.com/kubernetes-sigs/kro/blob/main/pkg/metadata/labels.go
 */
export function getOwnershipElements(item: KubeObject<any>): {
  nodes: GraphNode[];
  edges: GraphEdge[];
} {
  const labels = item.jsonData?.metadata?.labels ?? {};
  const instanceId = labels['kro.run/instance-id'];
  const instanceName = labels['kro.run/instance-name'];
  if (!instanceId || !instanceName) {
    return { nodes: [], edges: [] };
  }
  const instanceNode: GraphNode = {
    id: instanceId,
    label: instanceName,
    subtitle: labels['kro.run/instance-kind'] ?? 'kro instance',
    icon: <Icon icon="mdi:graph-outline" width="70%" height="70%" />,
    weight: 500,
    detailsComponent: InstanceNodeDetails,
    data: {
      cluster: item.cluster,
      name: instanceName,
      namespace: labels['kro.run/instance-namespace'],
      kind: labels['kro.run/instance-kind'],
      rgdName: labels['kro.run/resource-graph-definition-name'],
    },
  };
  const edges: GraphEdge[] = [
    {
      id: `kro-owns-${item.metadata.uid}`,
      source: instanceId,
      target: item.metadata.uid,
    },
  ];
  const rgdId = labels['kro.run/resource-graph-definition-id'];
  if (rgdId) {
    edges.push({
      id: `kro-defines-${instanceId}-${rgdId}`,
      source: rgdId,
      target: instanceId,
      label: 'defines',
    });
  }
  return { nodes: [instanceNode], edges };
}

/**
 * Build one Map sub-source that watches a single built-in kind with
 * kro's ownership label and emits its nodes plus synthesized ownership
 * elements.
 *
 * @param kind - The built-in kind to watch.
 * @returns A GraphSource for Headlamp's Map registry.
 */
function makeOwnedKindSource(kind: (typeof OWNED_KINDS)[number]) {
  return {
    id: `kro-owned-${kind.toLowerCase()}`,
    label: `${kind}s managed by kro`,
    useData() {
      const embedded = useIsEmbeddedGraph();
      const resourceClass = (K8s.ResourceClasses as Record<string, typeof KubeObject<any>>)[kind];
      const [items] = resourceClass.useList({
        labelSelector: KRO_OWNED_SELECTOR,
        ...(embedded ? { clusters: NO_CLUSTERS } : {}),
      });
      return useMemo(() => {
        if (embedded) {
          return EMPTY_ELEMENTS;
        }
        if (!items) {
          return null;
        }
        // Ownership elements repeat per owned item (each resource of an
        // instance synthesizes the same instance node and RGD edge), so
        // dedupe by id here. The Map's aggregation would drop duplicate
        // ids anyway (deduplicateGraphElements, first wins) — and still
        // merges the same instance node across kind sub-sources — but
        // emitting unique elements keeps this source self-contained and
        // avoids redundant allocations per render.
        const nodesById = new Map<string, GraphNode>();
        const edgesById = new Map<string, GraphEdge>();
        for (const item of items) {
          const health = getSubResourceHealth(item.kind, item.jsonData);
          nodesById.set(item.metadata.uid, {
            id: item.metadata.uid,
            kubeObject: item,
            status: health.status === '' ? undefined : health.status,
          });
          const ownership = getOwnershipElements(item);
          for (const node of ownership.nodes) {
            if (!nodesById.has(node.id)) {
              nodesById.set(node.id, node);
            }
          }
          for (const edge of ownership.edges) {
            if (!edgesById.has(edge.id)) {
              edgesById.set(edge.id, edge);
            }
          }
        }
        return { nodes: [...nodesById.values()], edges: [...edgesById.values()] };
      }, [items, embedded]);
    },
  };
}

const rgdSource = {
  id: 'kro-resourcegraphdefinitions',
  label: 'ResourceGraphDefinitions',
  useData() {
    const embedded = useIsEmbeddedGraph();
    const [rgds] = ResourceGraphDefinition.useList(embedded ? { clusters: NO_CLUSTERS } : {});
    return useMemo(() => {
      if (embedded) {
        return EMPTY_ELEMENTS;
      }
      if (!rgds) {
        return null;
      }
      const nodes: GraphNode[] = rgds.map(rgd => ({
        id: rgd.metadata.uid,
        kubeObject: rgd,
        status: rgd.state === 'Active' ? 'success' : rgd.state === 'Inactive' ? 'error' : 'warning',
        weight: 900,
      }));
      return { nodes, edges: [] };
    }, [rgds, embedded]);
  },
};

export const kroMapSource = {
  id: 'kro',
  label: 'kro',
  icon: <Icon icon="mdi:graph-outline" width="100%" height="100%" />,
  sources: [rgdSource, ...OWNED_KINDS.map(makeOwnedKindSource)],
};
