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

/** Minimal condition shape for MultiKueueCluster status rendering. */
export type MultiKueueConditionLike = Pick<
  KueueCondition,
  'type' | 'status' | 'reason' | 'message'
>;

/** Render user-readable connection status string. */
export function renderMultiKueueConnectionStatus(
  activeCondition?: MultiKueueConditionLike
): 'Connected' | 'Disconnected' | 'Unknown' {
  if (!activeCondition) {
    return 'Unknown';
  }

  if (activeCondition.status === 'True') {
    return 'Connected';
  }

  if (activeCondition.status === 'False') {
    return 'Disconnected';
  }

  return 'Unknown';
}

/** Render route params for cluster detail links. */
export function getMultiKueueClusterDetailRouteParams(name?: string) {
  return {
    name: name || '',
  };
}
