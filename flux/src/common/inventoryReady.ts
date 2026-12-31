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

export type InventoryReadyStatus = 'True' | 'False' | 'Unknown';

// Inventory objects can be of any kind. Most report readiness with a Ready
// condition, Deployments with Available, and CustomResourceDefinitions with
// NamesAccepted, so check those in that order.
const READY_CONDITION_TYPES = ['Ready', 'Available', 'NamesAccepted'];

/**
 * Returns the status of the readiness condition an inventory object reports,
 * or undefined when it reports none.
 */
export function inventoryReadyStatus(status?: {
  conditions?: Array<{ type?: string; status?: string }>;
}): InventoryReadyStatus | undefined {
  for (const type of READY_CONDITION_TYPES) {
    const condition = status?.conditions?.find(condition => condition.type === type);
    if (condition) {
      return condition.status === 'True' || condition.status === 'False'
        ? condition.status
        : 'Unknown';
    }
  }
  return undefined;
}
