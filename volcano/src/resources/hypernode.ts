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

import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { volcanoTopologyApiVersion } from '../utils/volcanoApi';
import { volcanoRoutePaths } from '../utils/volcanoRoutes';

/** Kind of object a HyperNode member selects. */
export type HyperNodeMemberType = 'Node' | 'HyperNode';

/**
 * Label selector requirement used by `labelMatch` members.
 * @see https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/#resources-that-support-set-based-requirements
 */
export interface HyperNodeLabelSelectorRequirement {
  /** Label key the requirement applies to. */
  key: string;
  /** One of In, NotIn, Exists or DoesNotExist. */
  operator: string;
  /** Values for In and NotIn. */
  values?: string[];
}

/**
 * Rules that select the nodes or HyperNodes of a member. Exactly one is set.
 * @see https://github.com/volcano-sh/apis/blob/ae35b8b12bc5ccb6ff5a62fcd9dca06234197e63/pkg/apis/topology/v1alpha1/hypernode_types.go#L117
 */
export interface HyperNodeMemberSelector {
  /** Selects the member with this exact name. */
  exactMatch?: {
    name: string;
  };
  /** Selects the members whose names match this regular expression. */
  regexMatch?: {
    pattern: string;
  };
  /** Selects nodes by label. Only used by Node members. */
  labelMatch?: {
    matchLabels?: Record<string, string>;
    matchExpressions?: HyperNodeLabelSelectorRequirement[];
  };
}

/**
 * One node or HyperNode group in a HyperNode.
 * @see https://github.com/volcano-sh/apis/blob/ae35b8b12bc5ccb6ff5a62fcd9dca06234197e63/pkg/apis/topology/v1alpha1/hypernode_types.go#L78
 */
export interface HyperNodeMember {
  /** Whether the member selects Nodes or HyperNodes. */
  type?: HyperNodeMemberType;
  /** Selection rules for the member. */
  selector?: HyperNodeMemberSelector;
}

/**
 * Desired configuration for a Volcano HyperNode.
 * @see https://github.com/volcano-sh/apis/blob/ae35b8b12bc5ccb6ff5a62fcd9dca06234197e63/pkg/apis/topology/v1alpha1/hypernode_types.go#L60
 */
export interface HyperNodeSpec {
  /** Level of the HyperNode in the network topology. Lower tiers are closer to the nodes. */
  tier: number;
  /** Optional name for the tier, for example "rack" or "spine". */
  tierName?: string;
  /** Nodes or HyperNodes that belong to this HyperNode. */
  members?: HyperNodeMember[];
}

/**
 * Standard Kubernetes condition reported on a HyperNode.
 */
export interface HyperNodeCondition {
  type: string;
  status: string;
  reason?: string;
  message?: string;
  lastTransitionTime?: string;
  observedGeneration?: number;
}

/**
 * Observed status for a Volcano HyperNode.
 * @see https://github.com/volcano-sh/apis/blob/ae35b8b12bc5ccb6ff5a62fcd9dca06234197e63/pkg/apis/topology/v1alpha1/hypernode_types.go#L150
 */
export interface HyperNodeStatus {
  /** Conditions about the current state of the HyperNode. */
  conditions?: HyperNodeCondition[];
  /** Number of nodes in the HyperNode, as reported by Volcano. */
  nodeCount?: number;
}

/**
 * Kubernetes object wrapper for Volcano HyperNode CRDs.
 * @see https://github.com/volcano-sh/apis/blob/ae35b8b12bc5ccb6ff5a62fcd9dca06234197e63/pkg/apis/topology/v1alpha1/hypernode_types.go#L35
 */
export interface KubeVolcanoHyperNode extends KubeObjectInterface {
  /** Desired HyperNode configuration. */
  spec: HyperNodeSpec;
  /** Observed HyperNode status. */
  status?: HyperNodeStatus;
}

export class VolcanoHyperNode extends KubeObject<KubeVolcanoHyperNode> {
  static kind = 'HyperNode';
  static apiName = 'hypernodes';
  static apiVersion = volcanoTopologyApiVersion;
  static isNamespaced = false;

  static get detailsRoute() {
    return volcanoRoutePaths.hyperNodeDetail;
  }

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status;
  }

  get tier(): number {
    return this.spec.tier;
  }

  get tierName(): string {
    return this.spec.tierName || '';
  }

  get members(): HyperNodeMember[] {
    return this.spec.members ?? [];
  }

  /** Volcano omits `nodeCount` when it is 0. */
  get nodeCount(): number {
    return this.status?.nodeCount ?? 0;
  }
}
