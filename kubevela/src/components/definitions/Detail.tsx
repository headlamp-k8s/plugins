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
  EmptyContent,
  Link,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Box } from '@mui/material';
import { useParams } from 'react-router-dom';
import { Application } from '../../resources/application';
import { getApplicationPhaseLevel } from '../../resources/applicationStatus';
import { DefinitionKind } from '../../resources/definition';
import { getApplicationsUsingDefinition } from '../../resources/definitionUsage';
import KubeVelaInstallGuard from '../common/KubeVelaInstallGuard';
import { PhaseLabel } from '../common/PhaseLabel';

/** An instance of any of the definition classes. */
type DefinitionItem = InstanceType<DefinitionKind['resourceClass']>;

/**
 * The Used By section: Applications that use the definition, resolved the
 * way KubeVela does (see getApplicationsUsingDefinition).
 *
 * @param props.kind - The definition kind.
 * @param props.definition - The definition.
 * @returns The section.
 */
function UsedBySection(props: { kind: DefinitionKind; definition: DefinitionItem }) {
  const { kind, definition } = props;
  const [apps, appsError] = Application.useList();
  const [sameTypeDefinitions] = kind.resourceClass.useList();

  const appsByUid = new Map((apps ?? []).map(app => [app.metadata.uid, app]));
  const users = getApplicationsUsingDefinition(
    definition.jsonData,
    kind.type,
    (apps ?? []).map(app => app.jsonData),
    (sameTypeDefinitions ?? []).map(other => other.jsonData)
  ).flatMap(user => appsByUid.get(user.metadata.uid) ?? []);

  return (
    <SectionBox title="Used By">
      <SimpleTable
        data={users}
        errorMessage={appsError ? appsError.message : null}
        emptyMessage="No Applications use this definition."
        columns={[
          {
            label: 'Application',
            getter: (app: Application) => <Link kubeObject={app}>{app.metadata.name}</Link>,
          },
          { label: 'Namespace', getter: (app: Application) => app.metadata.namespace },
          {
            label: 'Phase',
            getter: (app: Application) => (
              <PhaseLabel phase={app.phase} level={getApplicationPhaseLevel(app.phase)} />
            ),
          },
        ]}
      />
    </SectionBox>
  );
}

/**
 * The Template section: the definition's CUE template.
 *
 * @param props.template - The CUE template, if the definition has one.
 * @returns The section.
 */
function TemplateSection(props: { template?: string }) {
  return (
    <SectionBox title="Template">
      {props.template ? (
        <Box
          component="pre"
          sx={{ fontFamily: 'monospace', fontSize: '0.85rem', overflow: 'auto', maxHeight: 480 }}
        >
          {props.template}
        </Box>
      ) : (
        <EmptyContent>This definition has no CUE template.</EmptyContent>
      )}
    </SectionBox>
  );
}

/**
 * The details page of a definition, for the namespace and name in the
 * route. Shows the fields that apply to its kind, the Applications that use
 * it, its CUE template and its conditions.
 *
 * @param props.kind - The definition kind of the route.
 * @returns The details view, or a pointer to the installation guide.
 */
export default function DefinitionDetail(props: { kind: DefinitionKind }) {
  const { kind } = props;
  const { namespace, name } = useParams<{ namespace: string; name: string }>();

  return (
    <KubeVelaInstallGuard>
      <DetailsGrid
        resourceType={kind.resourceClass}
        namespace={namespace}
        name={name}
        withEvents
        extraInfo={(definition: DefinitionItem | null) =>
          definition && [
            { name: 'Description', value: definition.description, hide: !definition.description },
            { name: 'Alias', value: definition.alias, hide: !definition.alias },
            { name: 'Category', value: definition.category, hide: !definition.category },
            { name: 'Workload', value: definition.workload, hide: !definition.workload },
            {
              name: 'Applies To',
              value: (definition.spec.appliesToWorkloads ?? []).join(', '),
              hide: !definition.spec.appliesToWorkloads?.length,
            },
            {
              name: 'Conflicts With',
              value: (definition.spec.conflictsWith ?? []).join(', '),
              hide: !definition.spec.conflictsWith?.length,
            },
            {
              name: 'Pod Disruptive',
              value: definition.spec.podDisruptive ? 'Yes' : 'No',
              hide: kind.type !== 'trait',
            },
            { name: 'Stage', value: definition.spec.stage, hide: !definition.spec.stage },
            {
              name: 'Schematic',
              value: definition.schematicKind,
              hide: !definition.schematicKind,
            },
            {
              name: 'Latest Revision',
              value: definition.status.latestRevision?.name,
              hide: !definition.status.latestRevision,
            },
          ]
        }
        extraSections={(definition: DefinitionItem | null) =>
          definition
            ? [
                {
                  id: 'kubevela-used-by',
                  section: <UsedBySection kind={kind} definition={definition} />,
                },
                {
                  id: 'kubevela-template',
                  section: <TemplateSection template={definition.spec.schematic?.cue?.template} />,
                },
                {
                  id: 'kubevela-definition-conditions',
                  section: <ConditionsSection resource={definition.jsonData} />,
                },
              ]
            : []
        }
      />
    </KubeVelaInstallGuard>
  );
}
