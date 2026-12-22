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

import { describe, expect, it, vi } from 'vitest';
import { getRoutePath, matchKueueDetailPath } from './KueuePanelLinks';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ Activity: { launch: vi.fn() } }));
vi.mock('../admissionchecks/Detail', () => ({ default: () => null }));
vi.mock('../clusterqueues/Detail', () => ({ default: () => null }));
vi.mock('../cohorts/Detail', () => ({ default: () => null }));
vi.mock('../localqueues/Detail', () => ({ default: () => null }));
vi.mock('../resourceflavors/Detail', () => ({ default: () => null }));
vi.mock('../workloads/Detail', () => ({ default: () => null }));
vi.mock('../workloadpriorityclasses/Detail', () => ({ default: () => null }));
vi.mock('../../map/kueueMapSource', () => ({ kueueIconName: 'icon' }));

describe('matchKueueDetailPath', () => {
  it('matches namespaced Kueue detail routes', () => {
    expect(matchKueueDetailPath('/c/main/kueue/workloads/team-a/job-a-1234')).toMatchObject({
      kind: 'Workload',
      cluster: 'main',
      namespace: 'team-a',
      name: 'job-a-1234',
    });
  });

  it('matches cluster-scoped Kueue detail routes', () => {
    expect(matchKueueDetailPath('/c/main/kueue/clusterqueues/strict')).toMatchObject({
      kind: 'ClusterQueue',
      cluster: 'main',
      name: 'strict',
    });
  });

  it('matches WorkloadPriorityClass detail routes', () => {
    expect(matchKueueDetailPath('/c/main/kueue/workloadpriorityclasses/high')).toMatchObject({
      kind: 'WorkloadPriorityClass',
      cluster: 'main',
      name: 'high',
    });
  });

  it('uses the first cluster when several are selected', () => {
    expect(matchKueueDetailPath('/c/other+main/kueue/workloads/team-a/job-a')).toMatchObject({
      cluster: 'other',
      name: 'job-a',
    });
  });

  it('ignores list pages and other routes', () => {
    expect(matchKueueDetailPath('/c/main/kueue/workloads')).toBeNull();
    expect(matchKueueDetailPath('/c/main/jobs/team-a/job-a')).toBeNull();
  });
});

describe('getRoutePath', () => {
  it('reads the route from the hash in the desktop app', () => {
    const url = new URL('file:///opt/headlamp/index.html#/c/main/kueue/workloads/team-a/job-a');
    expect(getRoutePath(url, '')).toBe('/c/main/kueue/workloads/team-a/job-a');
  });

  it('drops the base URL', () => {
    const url = new URL('https://example.com/headlamp/c/main/kueue/workloads/team-a/job-a');
    expect(getRoutePath(url, '/headlamp')).toBe('/c/main/kueue/workloads/team-a/job-a');
  });

  it('keeps the pathname when served at the root', () => {
    const url = new URL('https://example.com/c/main/kueue/clusterqueues/strict');
    expect(getRoutePath(url, '')).toBe('/c/main/kueue/clusterqueues/strict');
  });
});
