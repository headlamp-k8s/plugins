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
 * Render the numeric value of a WorkloadPriorityClass.
 * Preserves 0 and negative integers as valid numeric priority values.
 */
export function renderPriorityValue(value?: number): string | number {
  if (value === undefined || value === null) {
    return '-';
  }

  return value;
}

/**
 * Render the human-readable description of a WorkloadPriorityClass.
 */
export function renderDescription(description?: string): string {
  if (!description || description.trim() === '') {
    return '-';
  }

  return description;
}
