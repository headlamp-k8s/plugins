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

import type { GraphEdge } from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { extensionApiVersion } from '../extensionDiscovery';
import type { SandboxClaim, SandboxWarmPool } from '../resources';

type Resource = Pick<KubeObject, 'cluster' | 'metadata'>;
type Claim = Pick<SandboxClaim, 'cluster' | 'metadata' | 'spec'>;
type WarmPool = Pick<SandboxWarmPool, 'cluster' | 'metadata' | 'spec'>;

const extensionApiGroup = extensionApiVersion.split('/')[0];

function scopedKey(resource: Resource, value: string) {
  return JSON.stringify([resource.cluster, resource.metadata.namespace, value]);
}

function edge(from: Resource, to: Resource): GraphEdge {
  const source = from.metadata.uid;
  const target = to.metadata.uid;
  // Use the same IDs as Headlamp's native edges so overlapping sources can deduplicate.
  return { id: `${source}-${target}`, source, target };
}

export function buildSandboxEdges(
  sandboxes: Resource[],
  claims: Claim[],
  warmPools: WarmPool[],
  templates: Resource[]
): GraphEdge[] {
  const poolsByName = new Map(warmPools.map(pool => [scopedKey(pool, pool.metadata.name), pool]));
  const templatesByName = new Map(
    templates.map(template => [scopedKey(template, template.metadata.name), template])
  );
  const claimsByUid = new Map(claims.map(claim => [scopedKey(claim, claim.metadata.uid), claim]));
  const edges: GraphEdge[] = [];

  for (const claim of claims) {
    const name = claim.spec.warmPoolRef?.name;
    const pool = name ? poolsByName.get(scopedKey(claim, name)) : undefined;
    if (pool) edges.push(edge(claim, pool));
  }

  for (const pool of warmPools) {
    const name = pool.spec.sandboxTemplateRef?.name;
    const template = name ? templatesByName.get(scopedKey(pool, name)) : undefined;
    if (template) edges.push(edge(pool, template));
  }

  for (const sandbox of sandboxes) {
    const owner = sandbox.metadata.ownerReferences?.find(reference => reference.controller);
    if (owner?.kind !== 'SandboxClaim' || owner.apiVersion.split('/')[0] !== extensionApiGroup) {
      continue;
    }
    const claim = claimsByUid.get(scopedKey(sandbox, owner.uid));
    if (claim) edges.push(edge(claim, sandbox));
  }

  return edges;
}
