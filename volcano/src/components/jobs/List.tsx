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

import { Link, ResourceListView, StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { VolcanoJob } from '../../resources/job';
import { getJobStatusColor } from '../../utils/status';
import { volcanoRouteNames } from '../../utils/volcanoRoutes';
import { VolcanoCoreInstallCheck } from '../common/CommonComponents';

/**
 * Renders the Volcano Jobs list page.
 *
 * @returns Jobs resource list view.
 */
export default function JobList() {
  return (
    <VolcanoCoreInstallCheck>
      <ResourceListView
        title="Volcano Jobs"
        resourceClass={VolcanoJob}
        columns={[
          'name',
          'namespace',
          {
            id: 'status',
            label: 'Status',
            getValue: (job: VolcanoJob) => job.phase,
            render: (job: VolcanoJob) => (
              <StatusLabel status={getJobStatusColor(job.phase)}>{job.phase}</StatusLabel>
            ),
          },
          {
            id: 'queue',
            label: 'Queue',
            getValue: (job: VolcanoJob) => job.queue,
            render: (job: VolcanoJob) => (
              <Link
                routeName={volcanoRouteNames.queueDetail}
                params={{ name: job.queue }}
                activeCluster={job.cluster}
              >
                {job.queue}
              </Link>
            ),
          },
          {
            id: 'running',
            label: 'Running',
            getValue: (job: VolcanoJob) => job.runningCount,
          },
          {
            id: 'min-available',
            label: 'Min Available',
            getValue: (job: VolcanoJob) => job.minAvailable,
          },
          {
            id: 'pending',
            label: 'Pending',
            getValue: (job: VolcanoJob) => job.pendingCount,
          },
          {
            id: 'succeeded',
            label: 'Succeeded',
            getValue: (job: VolcanoJob) => job.succeededCount,
          },
          {
            id: 'failed',
            label: 'Failed',
            getValue: (job: VolcanoJob) => job.failedCount,
          },
          {
            id: 'unknown',
            label: 'Unknown',
            getValue: (job: VolcanoJob) => job.unknownCount,
          },
          {
            id: 'retries',
            label: 'Retries',
            getValue: (job: VolcanoJob) => job.retryCount,
          },
          {
            id: 'replicas',
            label: 'Replicas',
            getValue: (job: VolcanoJob) => job.replicaCount,
          },
          {
            id: 'job-type',
            label: 'Job Type',
            getValue: (job: VolcanoJob) => job.jobType,
          },
          {
            id: 'tasks',
            label: 'Tasks',
            getValue: (job: VolcanoJob) => job.taskCount,
          },
          'age',
        ]}
      />
    </VolcanoCoreInstallCheck>
  );
}
