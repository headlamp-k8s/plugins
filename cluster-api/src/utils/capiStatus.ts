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

import { KubeObject } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';
import { getPhaseStatus } from '../components/common/util';
import { Condition, getCondition } from '../resources/common';

export type GraphNodeStatus = 'error' | 'success' | 'warning';

/**
 * Minimal interface for a CAPI resource status.
 */
interface CapiStatus {
  conditions?: Condition[];
  phase?: string;
}

/**
 * Minimal interface for a CapiResource to be used in the map view.
 */
export interface CapiResource extends KubeObject {
  status?: CapiStatus;
}

/**
 * Maps a condition to a GraphNodeStatus. Conditions are tri-state: only False
 * means the resource is not available or ready, while Unknown means its
 * controller has not decided yet, as while it is provisioning.
 */
function conditionStatus(condition: Condition): GraphNodeStatus {
  if (condition.status === 'True') return 'success';
  if (condition.status === 'False') return 'error';
  return 'warning';
}

/**
 * Derives an explicit GraphNodeStatus from a CAPI resource's conditions / phase.
 */
export function deriveCapiStatus(item: CapiResource): GraphNodeStatus | undefined {
  const conditions = item?.status?.conditions ?? [];

  // v1beta2
  const availableCond = getCondition(conditions, 'Available');
  if (availableCond) {
    return conditionStatus(availableCond);
  }

  // v1beta1
  const readyCond = getCondition(conditions, 'Ready');
  if (readyCond) {
    return conditionStatus(readyCond);
  }

  // Phase-based fallback using the centralized utility function
  const phase: string | undefined = item?.status?.phase;
  const status = getPhaseStatus(phase);
  if (status) {
    return status as GraphNodeStatus;
  }

  return undefined;
}
