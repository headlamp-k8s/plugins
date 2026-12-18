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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { ClusterQueue } from '../../resources/clusterQueue';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import { renderCohortLink } from '../common/KueueResourceLinks';

export default function ClusterQueueList() {
  const { t } = useTranslation();

  return (
    <KueueAdminResourceAccess
      resourceClass={ClusterQueue}
      resourceLabel={t('ClusterQueues')}
      verb="list"
    >
      <ResourceListView
        title={t('Kueue ClusterQueues')}
        resourceClass={ClusterQueue}
        columns={[
          'name',
          {
            id: 'cohort',
            label: t('Cohort'),
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.cohortName,
            render: (clusterQueue: ClusterQueue) => renderCohortLink(clusterQueue.spec.cohortName),
          },
          {
            id: 'queueingStrategy',
            label: t('Queueing Strategy'),
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.queueingStrategy,
          },
          {
            id: 'resourceGroups',
            label: t('Resource Groups'),
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.resourceGroupsDisplay,
          },
          {
            id: 'resourceFlavors',
            label: t('Resource Flavors'),
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.referencedFlavorNamesDisplay,
          },
          {
            id: 'pendingWorkloads',
            label: t('Pending Workloads'),
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.pendingWorkloads,
          },
          {
            id: 'admittedWorkloads',
            label: t('Admitted Workloads'),
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.admittedWorkloads,
          },
          {
            id: 'status',
            label: t('Status'),
            getValue: (clusterQueue: ClusterQueue) => clusterQueue.statusDisplay,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
