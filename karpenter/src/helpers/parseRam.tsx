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

export function parseRam(ramStr: string): number {
  if (!ramStr) return 0;
  const match = ramStr.match(/^(\d+)([KMGT]i?)?$/i);
  if (!match) return 0;

  const num = parseInt(match[1]);
  const unit = match[2]?.toUpperCase();

  const units: Record<string, number> = {
    K: 1024,
    KI: 1024,
    M: 1024 * 1024,
    MI: 1024 * 1024,
    G: 1024 * 1024 * 1024,
    GI: 1024 * 1024 * 1024,
    T: 1024 * 1024 * 1024 * 1024,
    TI: 1024 * 1024 * 1024 * 1024,
  };

  return num * (units[unit] || 1);
}
