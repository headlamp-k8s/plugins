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

import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Application } from '../../resources/application';
import { getApplicationPhaseLevel, getHealthSummary } from '../../resources/applicationStatus';
import KubeVelaInstallGuard from '../common/KubeVelaInstallGuard';
import { PhaseLabel } from '../common/PhaseLabel';

/**
 * The Applications list page: phase, components, component health and
 * workflow status of each Application.
 *
 * @returns The list view, or a pointer to the installation guide.
 */
export default function ApplicationList() {
  return (
    <KubeVelaInstallGuard>
      <ResourceListView
        title="Applications"
        resourceClass={Application}
        columns={[
          'name',
          'namespace',
          {
            id: 'phase',
            label: 'Phase',
            getValue: (app: Application) => app.phase,
            render: (app: Application) => (
              <PhaseLabel phase={app.phase} level={getApplicationPhaseLevel(app.phase)} />
            ),
          },
          {
            id: 'components',
            label: 'Components',
            getValue: (app: Application) =>
              (app.spec.components ?? []).map(component => component.name).join(', '),
          },
          {
            id: 'healthy',
            label: 'Healthy',
            getValue: (app: Application) => getHealthSummary(app.jsonData),
          },
          {
            id: 'workflow',
            label: 'Workflow',
            getValue: (app: Application) => app.status.workflow?.status ?? '-',
          },
          'age',
        ]}
      />
    </KubeVelaInstallGuard>
  );
}
