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

import { hasApiResource } from './volcanoApi';

describe('hasApiResource', () => {
  const resourceList = {
    kind: 'APIResourceList',
    groupVersion: 'scheduling.volcano.sh/v1beta1',
    resources: [
      { name: 'queues', kind: 'Queue' },
      { name: 'podgroups', kind: 'PodGroup' },
      { name: 'podgroups/status', kind: 'PodGroup' },
    ],
  };

  it('finds a resource served by the API group version', () => {
    expect(hasApiResource(resourceList, 'queues')).toBe(true);
  });

  it('does not match a missing resource or a subresource name', () => {
    expect(hasApiResource(resourceList, 'namespacequeues')).toBe(false);
    expect(hasApiResource(resourceList, 'status')).toBe(false);
  });

  it('returns false for an empty or malformed response', () => {
    expect(hasApiResource({ resources: [] }, 'queues')).toBe(false);
    expect(hasApiResource({}, 'queues')).toBe(false);
    expect(hasApiResource(null, 'queues')).toBe(false);
    expect(hasApiResource('not a resource list', 'queues')).toBe(false);
  });
});
