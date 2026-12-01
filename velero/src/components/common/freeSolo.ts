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

/** Trim entries, drop blanks, and keep the first occurrence of each value. */
export function normalizeFreeSoloValues(values: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const value of values) {
    const text = value.trim();
    if (!text || seen.has(text)) {
      continue;
    }
    seen.add(text);
    normalized.push(text);
  }
  return normalized;
}

/**
 * Include free-solo text the user typed but did not confirm with Enter.
 * Confirmed values are trimmed and de-duplicated as well, because Enter and
 * blur store them directly and skip the pending-text path.
 */
export function commitPendingValue(selected: string[], pending: string): string[] {
  return normalizeFreeSoloValues([...selected, pending]);
}
