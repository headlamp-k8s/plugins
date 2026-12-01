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

import { getTaskReplicas, getTotalReplicas } from './taskReplicas';

describe('getTaskReplicas', () => {
  it('returns the replicas when set', () => {
    expect(getTaskReplicas({ replicas: 3 })).toBe(3);
  });

  it('treats a missing replicas field as 0', () => {
    expect(getTaskReplicas({})).toBe(0);
  });
});

describe('getTotalReplicas', () => {
  it('sums replicas across tasks', () => {
    expect(getTotalReplicas([{ replicas: 2 }, { replicas: 3 }])).toBe(5);
  });

  it('counts tasks without replicas as 0 instead of returning NaN', () => {
    expect(getTotalReplicas([{ replicas: 2 }, {}])).toBe(2);
  });

  it('returns 0 when there are no tasks', () => {
    expect(getTotalReplicas(undefined)).toBe(0);
    expect(getTotalReplicas([])).toBe(0);
  });
});
