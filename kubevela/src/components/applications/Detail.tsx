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

import {
  ConditionsSection,
  DetailsGrid,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Box } from '@mui/material';
import { useParams } from 'react-router-dom';
import { Application } from '../../resources/application';
import {
  AppliedResource,
  ComponentRow,
  getApplicationPhaseLevel,
  getComponentRows,
  getStepDuration,
  getStepPhaseLevel,
  getStepRows,
  StepRow,
} from '../../resources/applicationStatus';
import KubeVelaInstallGuard from '../common/KubeVelaInstallGuard';
import { HealthLabel, PhaseLabel } from '../common/PhaseLabel';
import RevisionsSection from '../revisions/RevisionsSection';
import { AppliedResourceLink } from './AppliedResourceLink';

/**
 * The Components section: each component with its type, cluster, health
 * and traits.
 *
 * @param props.app - The Application.
 * @returns The section.
 */
function ComponentsSection(props: { app: Application }) {
  return (
    <SectionBox title="Components">
      <SimpleTable
        columns={[
          { label: 'Name', getter: (row: ComponentRow) => row.name },
          { label: 'Type', getter: (row: ComponentRow) => row.type },
          { label: 'Cluster', getter: (row: ComponentRow) => row.cluster || '-' },
          { label: 'Namespace', getter: (row: ComponentRow) => row.namespace },
          {
            label: 'Health',
            getter: (row: ComponentRow) => <HealthLabel healthy={row.healthy} />,
          },
          {
            label: 'Traits',
            getter: (row: ComponentRow) => row.traits.map(trait => trait.type).join(', ') || '-',
          },
          { label: 'Message', getter: (row: ComponentRow) => row.message || '-' },
        ]}
        data={getComponentRows(props.app.jsonData)}
      />
    </SectionBox>
  );
}

/**
 * The Workflow section: each step and sub-step with its phase and
 * duration, including steps that have not run yet.
 *
 * @param props.app - The Application.
 * @returns The section.
 */
function WorkflowSection(props: { app: Application }) {
  return (
    <SectionBox title="Workflow">
      <SimpleTable
        emptyMessage="The workflow has not started yet"
        columns={[
          {
            label: 'Step',
            getter: (row: StepRow) => (
              <Box sx={{ pl: row.isSubStep ? 3 : 0 }}>{row.name || row.id}</Box>
            ),
          },
          { label: 'Type', getter: (row: StepRow) => row.type ?? '-' },
          {
            label: 'Phase',
            getter: (row: StepRow) => (
              <PhaseLabel phase={row.phase} level={getStepPhaseLevel(row.phase)} />
            ),
          },
          { label: 'Duration', getter: (row: StepRow) => getStepDuration(row) },
          {
            label: 'Message',
            getter: (row: StepRow) => [row.reason, row.message].filter(Boolean).join(': ') || '-',
          },
        ]}
        data={getStepRows(props.app.jsonData)}
      />
    </SectionBox>
  );
}

/**
 * The Applied Resources section: the resources KubeVela created for the
 * Application, linked to their details pages.
 *
 * @param props.resources - The Application's `status.appliedResources`.
 * @returns The section.
 */
function AppliedResourcesSection(props: { resources: AppliedResource[] }) {
  return (
    <SectionBox title="Applied Resources">
      <SimpleTable
        columns={[
          { label: 'Kind', getter: (row: AppliedResource) => row.kind },
          {
            label: 'Name',
            getter: (row: AppliedResource) => <AppliedResourceLink resource={row} />,
          },
          { label: 'Namespace', getter: (row: AppliedResource) => row.namespace || '-' },
          { label: 'Cluster', getter: (row: AppliedResource) => row.cluster || 'local' },
          { label: 'Created by', getter: (row: AppliedResource) => row.creator || '-' },
        ]}
        data={props.resources}
      />
    </SectionBox>
  );
}

/**
 * The Application details page, for the namespace and name in the route.
 * Shows the phase, workflow, latest revision and policies, then the
 * components, workflow steps, applied resources, revisions and conditions.
 *
 * @returns The details view, or a pointer to the installation guide.
 */
export default function ApplicationDetail() {
  const { namespace, name } = useParams<{ namespace: string; name: string }>();

  return (
    <KubeVelaInstallGuard>
      <DetailsGrid
        resourceType={Application}
        namespace={namespace}
        name={name}
        withEvents
        extraInfo={(app: Application | null) =>
          app && [
            {
              name: 'Phase',
              value: <PhaseLabel phase={app.phase} level={getApplicationPhaseLevel(app.phase)} />,
            },
            {
              name: 'Workflow',
              value: [app.status.workflow?.status, app.status.workflow?.mode]
                .filter(Boolean)
                .join(', '),
              hide: !app.status.workflow,
            },
            {
              name: 'Workflow Message',
              value: app.status.workflow?.message,
              hide: !app.status.workflow?.message,
            },
            {
              name: 'Latest Revision',
              value: app.status.latestRevision?.name,
              hide: !app.status.latestRevision,
            },
            {
              name: 'Policies',
              value: (app.spec.policies ?? [])
                .map(policy => (policy.name ? `${policy.name} (${policy.type})` : policy.type))
                .join(', '),
              hide: !app.spec.policies?.length,
            },
          ]
        }
        extraSections={(app: Application | null) =>
          app
            ? [
                { id: 'kubevela-components', section: <ComponentsSection app={app} /> },
                { id: 'kubevela-workflow', section: <WorkflowSection app={app} /> },
                {
                  id: 'kubevela-applied-resources',
                  section: (
                    <AppliedResourcesSection resources={app.status.appliedResources ?? []} />
                  ),
                },
                { id: 'kubevela-revisions', section: <RevisionsSection app={app} /> },
                {
                  id: 'kubevela-conditions',
                  section: <ConditionsSection resource={app.jsonData} />,
                },
              ]
            : []
        }
      />
    </KubeVelaInstallGuard>
  );
}
