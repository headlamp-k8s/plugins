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

import { getCanaryResourceClass } from './canaryResourceClass';

test('returns undefined while the canary is still loading', () => {
  expect(getCanaryResourceClass(null)).toBeUndefined();
});

test('returns undefined when the canary is an error without makeCRClass', () => {
  expect(getCanaryResourceClass({ message: 'not found' })).toBeUndefined();
});

test('returns the resource class for a loaded canary', () => {
  class FakeCanaryClass {}
  expect(getCanaryResourceClass({ makeCRClass: () => FakeCanaryClass })).toBe(FakeCanaryClass);
});
