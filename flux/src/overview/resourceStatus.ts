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

import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/lib/k8s/cluster';

export type FluxResourceState = 'success' | 'failed' | 'suspended' | 'processing';

/** Ready reasons Flux reports while work is still in progress. */
const IN_PROGRESS_REASONS = ['DependencyNotReady', 'Progressing', 'ReconciliationInProgress'];

/**
 * Buckets a Flux resource for the overview chart, the health banner and the
 * "Failed" sort, so all three agree.
 *
 * Only a `Ready` condition that is definitely not met counts as failed. A
 * resource that is still reconciling (`Ready` is `Unknown`, an in-progress
 * reason, or no `Ready` condition yet) is processing.
 */
export function getFluxResourceState(resource: KubeObject): FluxResourceState {
  // Suspended wins over everything else, including a missing status.
  if (resource.jsonData.spec?.suspend) {
    return 'suspended';
  }

  const status = resource.jsonData.status;
  // No status at all is treated as success, as the overview always has.
  if (!status) {
    return 'success';
  }
  if (!Array.isArray(status.conditions)) {
    return 'processing';
  }

  const ready = status.conditions.find((condition: any) => condition.type === 'Ready');
  if (ready?.status === 'True') {
    return 'success';
  }
  if (!ready || ready.status === 'Unknown' || IN_PROGRESS_REASONS.includes(ready.reason ?? '')) {
    return 'processing';
  }
  return 'failed';
}

/** Number of items in `state`; 0 while the list is still loading. */
export function countFluxResources(items: KubeObject[] | null, state: FluxResourceState): number {
  if (items === null) return 0;
  return items.filter(item => getFluxResourceState(item) === state).length;
}
