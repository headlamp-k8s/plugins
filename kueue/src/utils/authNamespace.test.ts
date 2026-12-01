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

import { describe, expect, it } from 'vitest';
import { resolveAuthNamespace } from './authNamespace';

const namespaced = { isNamespaced: true };
const clusterScoped = { isNamespaced: false };

describe('resolveAuthNamespace', () => {
  it('scopes the check to the namespace for a namespaced resource', () => {
    expect(resolveAuthNamespace(namespaced, 'data-sci')).toBe('data-sci');
  });

  it('leaves the check cluster-wide when a namespaced resource has no namespace yet', () => {
    expect(resolveAuthNamespace(namespaced)).toBeUndefined();
    expect(resolveAuthNamespace(namespaced, '')).toBeUndefined();
  });

  it('ignores a namespace passed for a cluster-scoped resource', () => {
    // Narrowing a cluster-wide check would ask whether the user holds the verb in one
    // namespace, which is not what the caller means for a cluster-scoped resource.
    expect(resolveAuthNamespace(clusterScoped, 'data-sci')).toBeUndefined();
  });

  it('returns undefined for a cluster-scoped resource with no namespace', () => {
    expect(resolveAuthNamespace(clusterScoped)).toBeUndefined();
  });
});
