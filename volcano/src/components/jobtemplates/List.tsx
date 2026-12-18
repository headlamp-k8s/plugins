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

import { Link, ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { VolcanoJobTemplate } from '../../resources/jobtemplate';
import { volcanoRouteNames } from '../../utils/volcanoRoutes';
import { VolcanoFlowInstallCheck } from '../common/CommonComponents';

/**
 * Renders the Volcano JobTemplates list page.
 *
 * @returns JobTemplates resource list view.
 */
export default function JobTemplateList() {
  return (
    <VolcanoFlowInstallCheck>
      <ResourceListView
        title="Volcano JobTemplates"
        resourceClass={VolcanoJobTemplate}
        columns={[
          'name',
          'namespace',
          {
            id: 'queue',
            label: 'Queue',
            getValue: (jobTemplate: VolcanoJobTemplate) => jobTemplate.queue,
            render: (jobTemplate: VolcanoJobTemplate) => (
              <Link
                routeName={volcanoRouteNames.queueDetail}
                params={{ name: jobTemplate.queue }}
                activeCluster={jobTemplate.cluster}
              >
                {jobTemplate.queue}
              </Link>
            ),
          },
          {
            id: 'scheduler',
            label: 'Scheduler',
            getValue: (jobTemplate: VolcanoJobTemplate) => jobTemplate.schedulerName,
          },
          {
            id: 'min-available',
            label: 'Min Available',
            getValue: (jobTemplate: VolcanoJobTemplate) => jobTemplate.minAvailable,
          },
          {
            id: 'min-success',
            label: 'Min Success',
            getValue: (jobTemplate: VolcanoJobTemplate) => jobTemplate.minSuccess,
          },
          {
            id: 'max-retry',
            label: 'Max Retry',
            getValue: (jobTemplate: VolcanoJobTemplate) => jobTemplate.maxRetry,
          },
          {
            id: 'tasks',
            label: 'Tasks',
            getValue: (jobTemplate: VolcanoJobTemplate) => jobTemplate.taskCount,
          },
          {
            id: 'generated-jobs',
            label: 'Generated Jobs',
            getValue: (jobTemplate: VolcanoJobTemplate) => jobTemplate.generatedJobCount,
          },
          'age',
        ]}
      />
    </VolcanoFlowInstallCheck>
  );
}
