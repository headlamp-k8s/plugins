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

import { KubeClusterQueue } from '../../../resources/clusterQueue';
import { KubeResourceFlavor } from '../../../resources/resourceFlavor';

/**
 * Storybook fixtures mirroring the manifests in kueue/test-files/deploy, with
 * the metadata a cluster would add (uid, creationTimestamp) filled in.
 */

/** From test-files/deploy/resourceflavor-default.yaml */
const defaultFlavor: KubeResourceFlavor = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'ResourceFlavor',
  metadata: {
    name: 'default-flavor',
    uid: 'resourceflavor-default-flavor',
    creationTimestamp: '2026-01-01T00:00:00Z',
  },
  spec: {
    nodeLabels: {
      'kubernetes.io/os': 'linux',
    },
  },
};

/** From test-files/deploy/resourceflavor-spot.yaml */
const spotFlavor: KubeResourceFlavor = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'ResourceFlavor',
  metadata: {
    name: 'spot-flavor',
    uid: 'resourceflavor-spot-flavor',
    creationTimestamp: '2026-01-02T00:00:00Z',
  },
  spec: {
    nodeLabels: {
      'cloud.provider.com/capacity-type': 'spot',
    },
    nodeTaints: [
      {
        key: 'cloud.provider.com/preemptible',
        value: 'true',
        effect: 'NoSchedule',
      },
    ],
    tolerations: [
      {
        key: 'cloud.provider.com/preemptible',
        operator: 'Equal',
        value: 'true',
        effect: 'NoSchedule',
      },
    ],
  },
};

/** From test-files/deploy/resourceflavor-topology.yaml */
const topologyAwareFlavor: KubeResourceFlavor = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'ResourceFlavor',
  metadata: {
    name: 'topology-aware-flavor',
    uid: 'resourceflavor-topology-aware-flavor',
    creationTimestamp: '2026-01-03T00:00:00Z',
  },
  spec: {
    nodeLabels: {
      'topology.kubernetes.io/region': 'us-east-1',
    },
    topologyName: 'default',
  },
};

export const allResourceFlavors: KubeResourceFlavor[] = [
  defaultFlavor,
  spotFlavor,
  topologyAwareFlavor,
];

/**
 * From test-files/deploy/clusterqueue-team-a.yaml, so the detail view's
 * related ClusterQueues section has a queue using default-flavor and
 * spot-flavor.
 */
export const teamAClusterQueue: KubeClusterQueue = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'ClusterQueue',
  metadata: {
    name: 'team-a',
    uid: 'clusterqueue-team-a',
    creationTimestamp: '2026-01-01T00:00:00Z',
  },
  spec: {
    cohortName: 'default',
    queueingStrategy: 'BestEffortFIFO',
    namespaceSelector: {
      matchLabels: {
        'kubernetes.io/metadata.name': 'default',
      },
    },
    resourceGroups: [
      {
        coveredResources: ['cpu', 'memory'],
        flavors: [
          {
            name: 'default-flavor',
            resources: [
              { name: 'cpu', nominalQuota: '8' },
              { name: 'memory', nominalQuota: '32Gi' },
            ],
          },
          {
            name: 'spot-flavor',
            resources: [
              { name: 'cpu', nominalQuota: '16' },
              { name: 'memory', nominalQuota: '64Gi' },
            ],
          },
        ],
      },
    ],
    preemption: {
      reclaimWithinCohort: 'LowerPriority',
      withinClusterQueue: 'LowerPriority',
    },
  },
};
