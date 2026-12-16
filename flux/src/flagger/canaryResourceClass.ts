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

// Duck-type makeCRClass instead of importing ApiError: that import resolves to a host
// API path older Headlamp versions don't provide, which crashes the page at load.
export function getCanaryResourceClass(canary: unknown) {
  return canary && typeof (canary as { makeCRClass?: unknown }).makeCRClass === 'function'
    ? (canary as { makeCRClass: () => unknown }).makeCRClass()
    : undefined;
}
