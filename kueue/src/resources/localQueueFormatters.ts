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

import type { KueueCondition } from './clusterQueue';

/** Minimal LocalQueue condition shape needed to summarize queue readiness. */
export type LocalQueueConditionLike = Pick<
  KueueCondition,
  'type' | 'status' | 'reason' | 'message'
>;

/** Render the ClusterQueue reference for LocalQueue list and detail views. */
export function renderClusterQueueName(clusterQueue?: string) {
  return clusterQueue || '-';
}

/** Render the LocalQueue stop policy, falling back when the API omits the field. */
export function renderStopPolicy(stopPolicy?: string) {
  return stopPolicy || '-';
}

/** Render a workload count while preserving explicit zero values. */
export function renderWorkloadCount(count?: number) {
  return count ?? 0;
}

/** Render the user-facing LocalQueue status from its Active condition. */
export function renderLocalQueueStatus(activeCondition?: LocalQueueConditionLike) {
  if (!activeCondition) {
    return 'Unknown';
  }

  if (activeCondition.status === 'True') {
    return 'Active';
  }

  if (activeCondition.status === 'False') {
    return 'Inactive';
  }

  return 'Unknown';
}

/** Build route params for a namespaced LocalQueue detail link. */
export function getLocalQueueDetailRouteParams(namespace?: string, name?: string) {
  return {
    namespace: namespace || '',
    name: name || '',
  };
}
