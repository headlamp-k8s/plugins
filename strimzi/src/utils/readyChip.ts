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

/**
 * Map a Kubernetes `Ready` condition status (`True` / `False` / `Unknown`,
 * or `undefined` if the operator hasn't reported one yet) to a chip
 * label + MUI palette key.
 *
 * Kubernetes' `ConditionStatus` is a tri-state, so we treat the literal
 * string `'Unknown'` the same as a missing condition: both render as
 * the neutral "Unknown" chip rather than silently flipping to "Not Ready".
 * Keeping this in one place stops the production list chips drifting
 * from the Storybook chips that already handled `'Unknown'` correctly.
 */
export type ReadyChipColor = 'success' | 'warning' | 'default';

export interface ReadyChipProps {
  label: 'Ready' | 'Not Ready' | 'Unknown';
  color: ReadyChipColor;
}

export function readyChipProps(status: string | undefined | null): ReadyChipProps {
  if (status === 'True') {
    return { label: 'Ready', color: 'success' };
  }
  if (status == null || status === 'Unknown') {
    return { label: 'Unknown', color: 'default' };
  }
  return { label: 'Not Ready', color: 'warning' };
}
