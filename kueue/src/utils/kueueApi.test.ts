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
import { kueueApiGroup, kueueApiVersions } from './kueueApi';
import { kueueRouteNames, kueueRoutePaths } from './kueueRoutes';

describe('Kueue API constants', () => {
  it('uses the Kueue API group with current and previous ResourceFlavor versions', () => {
    expect(kueueApiGroup).toBe('kueue.x-k8s.io');
    expect(kueueApiVersions).toEqual(['kueue.x-k8s.io/v1beta2', 'kueue.x-k8s.io/v1beta1']);
  });

  it('defines ResourceFlavor list and detail routes', () => {
    expect(kueueRoutePaths.resourceFlavorsList).toBe('/kueue/resourceflavors');
    expect(kueueRoutePaths.resourceFlavorDetail).toBe('/kueue/resourceflavors/:name');
  });

  it('defines ClusterQueue list and detail routes', () => {
    expect(kueueRoutePaths.clusterQueuesList).toBe('/kueue/clusterqueues');
    expect(kueueRoutePaths.clusterQueueDetail).toBe('/kueue/clusterqueues/:name');
  });

  it('defines Cohort list and detail routes', () => {
    expect(kueueRoutePaths.cohortsList).toBe('/kueue/cohorts');
    expect(kueueRoutePaths.cohortDetail).toBe('/kueue/cohorts/:name');
  });

  it('defines MultiKueueConfig list and detail routes', () => {
    expect(kueueRoutePaths.multiKueueConfigsList).toBe('/kueue/multikueueconfigs');
    expect(kueueRoutePaths.multiKueueConfigDetail).toBe('/kueue/multikueueconfigs/:name');
  });

  it('defines ProvisioningRequestConfig list and detail routes', () => {
    expect(kueueRoutePaths.provisioningRequestConfigsList).toBe(
      '/kueue/provisioningrequestconfigs'
    );
    expect(kueueRoutePaths.provisioningRequestConfigDetail).toBe(
      '/kueue/provisioningrequestconfigs/:name'
    );
  });

  it('defines Workload list and namespaced detail routes', () => {
    expect(kueueRoutePaths.workloadsList).toBe('/kueue/workloads');
    expect(kueueRoutePaths.workloadDetail).toBe('/kueue/workloads/:namespace/:name');
  });

  it('names routes with readable titles that stay unique ignoring case', () => {
    const names = Object.values(kueueRouteNames);
    expect(kueueRouteNames.clusterQueuesList).toBe('Kueue ClusterQueues');
    expect(new Set(names.map(name => name.toLowerCase())).size).toBe(names.length);
    names.forEach(name => expect(name).toMatch(/^Kueue [A-Z]/));
  });
});
