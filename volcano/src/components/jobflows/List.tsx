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

import { ResourceListView, StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { VolcanoJobFlow } from '../../resources/jobflow';
import { getJobFlowStatusColor } from '../../utils/status';
import { VolcanoFlowInstallCheck } from '../common/CommonComponents';
import { getJobFlowGeneratedJobCount, getJobFlowPhaseCount } from './jobFlow';

/**
 * Renders the Volcano JobFlows list page.
 *
 * @returns JobFlows resource list view.
 */
export default function JobFlowList() {
  return (
    <VolcanoFlowInstallCheck>
      <ResourceListView
        title="Volcano JobFlows"
        resourceClass={VolcanoJobFlow}
        columns={[
          'name',
          'namespace',
          {
            id: 'status',
            label: 'Status',
            getValue: (jobFlow: VolcanoJobFlow) => jobFlow.phase,
            render: (jobFlow: VolcanoJobFlow) => (
              <StatusLabel status={getJobFlowStatusColor(jobFlow.phase)}>
                {jobFlow.phase}
              </StatusLabel>
            ),
          },
          {
            id: 'retain-policy',
            label: 'Retain Policy',
            getValue: (jobFlow: VolcanoJobFlow) => jobFlow.jobRetainPolicy,
          },
          {
            id: 'flows',
            label: 'Flows',
            getValue: (jobFlow: VolcanoJobFlow) => jobFlow.flowCount,
          },
          {
            id: 'generated',
            label: 'Generated',
            getValue: (jobFlow: VolcanoJobFlow) => getJobFlowGeneratedJobCount(jobFlow),
          },
          {
            id: 'running',
            label: 'Running',
            getValue: (jobFlow: VolcanoJobFlow) => getJobFlowPhaseCount(jobFlow, ['Running']),
          },
          {
            id: 'failed',
            label: 'Failed',
            getValue: (jobFlow: VolcanoJobFlow) => getJobFlowPhaseCount(jobFlow, ['Failed']),
          },
          {
            id: 'completed',
            label: 'Completed',
            getValue: (jobFlow: VolcanoJobFlow) =>
              getJobFlowPhaseCount(jobFlow, ['Completed', 'Completing']),
          },
          'age',
        ]}
      />
    </VolcanoFlowInstallCheck>
  );
}
