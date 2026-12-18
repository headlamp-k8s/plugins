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
import { Workload } from '../../resources/workload';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function WorkloadList() {
  const { t } = useTranslation();
  return (
    <KueueAdminResourceAccess
      resourceClass={Workload}
      resourceLabel={t('Workloads')}
      verb="list"
      accessDescription={t('Kueue Workloads are namespaced user workload resources.')}
    >
      <ResourceListView
        title={t('Kueue Workloads')}
        resourceClass={Workload}
        columns={[
          'name',
          'namespace',
          {
            id: 'queue',
            label: t('Queue'),
            getValue: (workload: Workload) => workload.queueNameDisplay,
          },
          {
            id: 'priority',
            label: t('Priority'),
            getValue: (workload: Workload) => workload.priorityDisplay,
          },
          {
            id: 'priorityClass',
            label: t('Priority Class'),
            getValue: (workload: Workload) => workload.priorityClassDisplay,
          },
          {
            id: 'active',
            label: t('Active'),
            getValue: (workload: Workload) => workload.activeDisplay,
          },
          {
            id: 'admitted',
            label: t('Admitted'),
            getValue: (workload: Workload) => workload.admittedDisplay,
          },
          {
            id: 'finished',
            label: t('Finished'),
            getValue: (workload: Workload) => workload.finishedDisplay,
          },
          {
            id: 'status',
            label: t('Status'),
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
  );
}
