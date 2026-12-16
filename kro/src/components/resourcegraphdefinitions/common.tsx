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

import { StatusLabel } from '@kinvolk/headlamp-plugin/lib/components/common';

/**
 * Map a kro state string onto a Headlamp StatusLabel: Active-ish
 * states show success, Inactive/Failed-ish states error, anything
 * else warning.
 *
 * @param props.state - The state string (any casing); "-" or empty
 *   renders as plain "-".
 * @returns A colored status chip, or plain text when there is no state.
 */
export function KroStateLabel(props: { state?: string }) {
  const { state } = props;
  if (!state || state === '-') {
    return <>-</>;
  }
  const normalized = state.toLowerCase();
  const status =
    normalized === 'active' ? 'success' : normalized === 'inactive' ? 'error' : 'warning';
  return <StatusLabel status={status}>{state}</StatusLabel>;
}
