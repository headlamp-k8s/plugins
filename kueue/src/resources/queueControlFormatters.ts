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

import type { StopPolicy } from './clusterQueue';

export type StopPolicyColor = 'success' | 'warning' | 'error' | 'default';

/**
 * Returns a theme-friendly color representing the queue's maintenance state.
 */
export function getStopPolicyColor(stopPolicy?: StopPolicy | string): StopPolicyColor {
  switch (stopPolicy) {
    case 'HoldAndDrain':
      return 'error';
    case 'Hold':
      return 'warning';
    case 'None':
    case undefined:
    case '':
    case '-':
      return 'success';
    default:
      return 'default';
  }
}

/**
 * Returns a human-readable title for the StopPolicy state.
 */
export function getStopPolicyLabel(stopPolicy?: StopPolicy | string): string {
  switch (stopPolicy) {
    case 'HoldAndDrain':
      return 'Drain (HoldAndDrain)';
    case 'Hold':
      return 'Paused (Hold)';
    case 'None':
    case undefined:
    case '':
    case '-':
      return 'No maintenance stop policy (None)';
    default:
      return stopPolicy;
  }
}

/**
 * Returns a detailed operational description explaining the impact of the policy.
 */
export function getStopPolicyDescription(stopPolicy?: StopPolicy | string): string {
  switch (stopPolicy) {
    case 'HoldAndDrain':
      return 'Queue is in Drain mode: new admissions are blocked, admitted workloads are evicted, and reservations for Reserving workloads are cancelled.';
    case 'Hold':
      return 'Queue is in Pause mode: new admissions are blocked, reservations for Reserving workloads are cancelled, and in-flight workloads continue running.';
    case 'None':
    case undefined:
    case '':
    case '-':
      return 'No maintenance stop policy is applied to this queue.';
    default:
      return `Custom stop policy: ${stopPolicy}`;
  }
}

/**
 * Returns the target patch object for updating the queue's stop policy.
 */
export function createStopPolicyPatch(stopPolicy: StopPolicy) {
  return {
    spec: {
      stopPolicy,
    },
  };
}
