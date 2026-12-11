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

import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { ClusterQueue } from '../../resources/clusterQueue';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import { renderClusterQueueLink, renderCohortLink } from '../common/KueueResourceLinks';

export default function ClusterQueueList() {
  return (
    <KueueAdminResourceAccess
      resourceClass={ClusterQueue}
      resourceLabel="ClusterQueues"
      verb="list"
    >
      <ResourceListView
        title="Kueue ClusterQueues"
        resourceClass={ClusterQueue}
        columns={[
          {
            id: 'name',
            label: 'Name',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.metadata.name,
            render: (clusterQueue: ClusterQueue) =>
              renderClusterQueueLink(clusterQueue.metadata.name, clusterQueue.cluster),
          },
          {
            id: 'cohort',
            label: 'Cohort',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.cohortName,
            render: (clusterQueue: ClusterQueue) => renderCohortLink(clusterQueue.spec.cohortName),
          },
          {
            id: 'queueingStrategy',
            label: 'Queueing Strategy',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.queueingStrategy,
          },
          {
            id: 'resourceGroups',
            label: 'Resource Groups',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.resourceGroupsDisplay,
          },
          {
            id: 'resourceFlavors',
            label: 'Resource Flavors',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.referencedFlavorNamesDisplay,
          },
          {
            id: 'pendingWorkloads',
            label: 'Pending Workloads',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.pendingWorkloads,
          },
          {
            id: 'admittedWorkloads',
            label: 'Admitted Workloads',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.admittedWorkloads,
          },
          {
            id: 'status',
            label: 'Status',
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.statusDisplay,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
