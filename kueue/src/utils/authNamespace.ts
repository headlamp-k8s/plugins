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

import { KubeObjectClass } from '@kinvolk/headlamp-plugin/lib/lib/k8s/KubeObject';

/**
 * Returns the namespace an access check should be scoped to.
 *
 * A SelfSubjectAccessReview with no namespace asks whether the user holds the verb
 * cluster-wide. That is the right question for cluster-scoped resources and the wrong one
 * for namespaced resources, where a user granted access through a namespace-scoped
 * RoleBinding would be refused despite being able to read the resource.
 *
 * Cluster-scoped classes therefore always resolve to `undefined`, so a namespace passed by
 * mistake cannot narrow a check that is meant to be cluster-wide.
 */
export function resolveAuthNamespace(
  resourceClass: Pick<KubeObjectClass, 'isNamespaced'>,
  namespace?: string
): string | undefined {
  if (!resourceClass.isNamespaced) {
    return undefined;
  }

  return namespace || undefined;
}
