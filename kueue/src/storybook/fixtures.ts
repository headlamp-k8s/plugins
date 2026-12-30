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

import type { KubeClusterQueue, KueueCondition } from '../resources/clusterQueue';
import type { KubeLocalQueue } from '../resources/localQueue';
import type { KubeResourceFlavor } from '../resources/resourceFlavor';
import type { KubeWorkload, WorkloadSpec } from '../resources/workload';
import type { PendingWorkloadSummaryItem } from '../resources/workloadFormatters';
import { kueueApiVersions } from '../utils/kueueApi';

const apiVersion = kueueApiVersions[0];
const creationTimestamp = '2026-01-15T09:00:00Z';

function metadata(name: string, namespace?: string) {
  return { name, namespace, uid: name, creationTimestamp, resourceVersion: '1' };
}

function condition(
  type: string,
  status: KueueCondition['status'],
  reason: string,
  message: string
): KueueCondition {
  return { type, status, reason, message, lastTransitionTime: creationTimestamp };
}

const active = condition('Active', 'True', 'Ready', 'Queue is ready to admit workloads.');
const stopped = condition('Active', 'False', 'Stopped', 'Queue is stopped.');

export const resourceFlavors: KubeResourceFlavor[] = [
  {
    apiVersion,
    kind: 'ResourceFlavor',
    metadata: metadata('default-flavor'),
    spec: { nodeLabels: { 'kubernetes.io/os': 'linux' } },
  },
  {
    apiVersion,
    kind: 'ResourceFlavor',
    metadata: metadata('spot-flavor'),
    spec: {
      nodeLabels: { 'cloud.provider.com/capacity-type': 'spot' },
      nodeTaints: [{ key: 'cloud.provider.com/preemptible', value: 'true', effect: 'NoSchedule' }],
      tolerations: [
        {
          key: 'cloud.provider.com/preemptible',
          operator: 'Equal',
          value: 'true',
          effect: 'NoSchedule',
        },
      ],
    },
  },
];

const queueStatus = {
  pendingWorkloads: 1,
  admittedWorkloads: 1,
  reservingWorkloads: 1,
  conditions: [active],
  flavorsUsage: [
    {
      name: 'default-flavor',
      resources: [
        { name: 'cpu', total: '200m' },
        { name: 'memory', total: '128Mi' },
      ],
    },
  ],
};

export const clusterQueues: KubeClusterQueue[] = [
  {
    apiVersion,
    kind: 'ClusterQueue',
    metadata: metadata('team-a'),
    spec: {
      cohortName: 'default',
      queueingStrategy: 'BestEffortFIFO',
      namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': 'default' } },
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
    },
    status: queueStatus,
  },
  {
    apiVersion,
    kind: 'ClusterQueue',
    metadata: metadata('team-b'),
    spec: { queueingStrategy: 'StrictFIFO', stopPolicy: 'Hold', namespaceSelector: {} },
    status: { conditions: [stopped] },
  },
];

export const localQueues: KubeLocalQueue[] = [
  {
    apiVersion,
    kind: 'LocalQueue',
    metadata: metadata('team-a-queue', 'default'),
    spec: { clusterQueue: 'team-a' },
    status: queueStatus,
  },
  {
    apiVersion,
    kind: 'LocalQueue',
    metadata: metadata('team-b-queue', 'default'),
    spec: { clusterQueue: 'team-b', stopPolicy: 'HoldAndDrain' },
    status: { conditions: [stopped] },
  },
];

const workloadSpec: WorkloadSpec = {
  queueName: 'team-a-queue',
  active: true,
  priority: 0,
  podSets: [
    {
      name: 'main',
      count: 2,
      template: {
        spec: {
          containers: [
            {
              name: 'worker',
              image: 'busybox:1.36',
              resources: { requests: { cpu: '100m', memory: '64Mi' } },
            },
          ],
        },
      },
    },
  ],
};

export const pendingWorkload = {
  metadata: metadata('large-batch', 'default'),
  localQueueName: workloadSpec.queueName,
  priority: workloadSpec.priority,
  positionInClusterQueue: 0,
  positionInLocalQueue: 0,
} satisfies PendingWorkloadSummaryItem;

export const workloads: KubeWorkload[] = [
  {
    apiVersion,
    kind: 'Workload',
    metadata: metadata('sample-kueue-workload', 'default'),
    spec: workloadSpec,
    status: {
      conditions: [
        condition(
          'QuotaReserved',
          'True',
          'QuotaReserved',
          'Quota reserved in ClusterQueue team-a'
        ),
        condition('Admitted', 'True', 'Admitted', 'Admitted by ClusterQueue team-a'),
      ],
      admission: {
        clusterQueue: 'team-a',
        podSetAssignments: [
          {
            name: 'main',
            count: 2,
            flavors: { cpu: 'default-flavor', memory: 'default-flavor' },
            resourceUsage: { cpu: '200m', memory: '128Mi' },
          },
        ],
      },
    },
  },
  {
    apiVersion,
    kind: 'Workload',
    metadata: pendingWorkload.metadata,
    spec: { ...workloadSpec, podSets: [{ ...workloadSpec.podSets[0], count: 500 }] },
    status: {
      conditions: [condition('QuotaReserved', 'False', 'Pending', 'Insufficient quota for cpu.')],
      resourceRequests: [{ name: 'main', resources: { cpu: '50', memory: '32000Mi' } }],
    },
  },
  {
    apiVersion,
    kind: 'Workload',
    metadata: metadata('completed-batch', 'default'),
    spec: workloadSpec,
    status: {
      conditions: [condition('Finished', 'True', 'Succeeded', 'Job finished successfully.')],
    },
  },
];
