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
import { getCohortName } from '../../resources/clusterQueueCompat';
import { Workload } from '../../resources/workload';
import KueueAdminResourceAccess, {
  KueueInstallationGate,
} from '../common/KueueAdminResourceAccess';
import { renderCohortLink } from '../common/KueueResourceLinks';

export default function KueueOverview() {
  // One installation gate for the page, so a cluster without Kueue gets one empty state.
  return (
    <KueueInstallationGate>
      <KueueAdminResourceAccess
        resourceClass={Workload}
        resourceLabel="Workloads"
        verb="list"
        accessDescription="Kueue Workloads are namespaced user workload resources."
        installationChecked
      >
        <ResourceListView
          title="Blocked Workloads"
          id="kueue-overview-blocked-workloads"
          resourceClass={Workload}
          filterFunction={(workload: Workload) => !!workload.blockerStage}
          defaultSortingColumn={{ id: 'blockedOn', desc: false }}
          columns={[
            'name',
            'namespace',
            {
              id: 'queue',
              label: 'Queue',
              getValue: (workload: Workload) => workload.queueNameDisplay,
            },
            {
              id: 'status',
              label: 'Status',
              getValue: (workload: Workload) => workload.statusDisplay,
            },
            {
              id: 'blockedOn',
              label: 'Blocked On',
              getValue: (workload: Workload) => workload.blockerStageDisplay,
            },
            'age',
          ]}
        />
      </KueueAdminResourceAccess>
      <KueueAdminResourceAccess
        resourceClass={ClusterQueue}
        resourceLabel="ClusterQueues"
        verb="list"
        installationChecked
      >
        <ResourceListView
          title="ClusterQueues"
          id="kueue-overview-clusterqueues"
          resourceClass={ClusterQueue}
          columns={[
            'name',
            {
              id: 'cohort',
              label: 'Cohort',
              getValue: (clusterQueue: ClusterQueue) => clusterQueue.cohortName,
              render: (clusterQueue: ClusterQueue) =>
                renderCohortLink(getCohortName(clusterQueue.spec)),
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
          ]}
        />
      </KueueAdminResourceAccess>
    </KueueInstallationGate>
  );
}
