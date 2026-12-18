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

/** Headlamp status colour for a kro state. */
export type KroStateStatus = 'success' | 'warning' | 'error';

/**
 * Map a kro state onto a Headlamp status colour, ignoring case.
 *
 * Covers both kro state sets: ResourceGraphDefinitions report
 * "Active" or "Inactive", and instances report "ACTIVE",
 * "IN_PROGRESS", "DELETING" or "ERROR". "FAILED" is treated as an
 * error too. Any other state is a warning.
 *
 * @param state - The state string, e.g. `status.state`.
 * @returns The status colour to show.
 */
export function getKroStateStatus(state: string | undefined): KroStateStatus {
  switch (state?.toLowerCase()) {
    case 'active':
      return 'success';
    case 'inactive':
    case 'error':
    case 'failed':
      return 'error';
    default:
      return 'warning';
  }
}
