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

import { ResourceListView, Tabs } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useHistory, useLocation } from 'react-router-dom';
import { DEFINITION_KINDS, DefinitionKind } from '../../resources/definition';
import KubeVelaInstallGuard from '../common/KubeVelaInstallGuard';

/** An instance of any of the definition classes. */
type DefinitionItem = InstanceType<DefinitionKind['resourceClass']>;

/**
 * Returns the list columns that only one definition kind has: Workload for
 * components, Applies To for traits and Category for workflow steps.
 *
 * @param kind - The definition kind.
 * @returns The extra columns, or none for policies.
 */
function kindColumns(kind: DefinitionKind) {
  if (kind.type === 'component') {
    return [
      {
        id: 'workload',
        label: 'Workload',
        getValue: (definition: DefinitionItem) => definition.workload || '-',
      },
    ];
  }
  if (kind.type === 'trait') {
    return [
      {
        id: 'applies-to',
        label: 'Applies To',
        getValue: (definition: DefinitionItem) =>
          (definition.spec.appliesToWorkloads ?? []).join(', ') || '-',
      },
    ];
  }
  if (kind.type === 'workflowstep') {
    return [
      {
        id: 'category',
        label: 'Category',
        getValue: (definition: DefinitionItem) => definition.category || '-',
      },
    ];
  }
  return [];
}

/**
 * Lists the definitions of one kind.
 *
 * @param props.kind - The definition kind.
 * @returns The list view.
 */
function DefinitionTable(props: { kind: DefinitionKind }) {
  const { kind } = props;

  return (
    <ResourceListView
      title={`${kind.resourceClass.kind}s`}
      resourceClass={kind.resourceClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'description',
          label: 'Description',
          getValue: (definition: DefinitionItem) => definition.description || '-',
        },
        ...kindColumns(kind),
        'age',
      ]}
    />
  );
}

/**
 * The Definitions page: one tab per definition kind. The selected tab is
 * kept in the `type` URL query parameter, so links can open a given tab.
 *
 * @returns The tabs, or a pointer to the installation guide.
 */
export default function DefinitionList() {
  const history = useHistory();
  const location = useLocation();
  const selected = new URLSearchParams(location.search).get('type');
  const index = Math.max(
    DEFINITION_KINDS.findIndex(kind => kind.path === selected),
    0
  );

  return (
    <KubeVelaInstallGuard>
      <Tabs
        ariaLabel="Definition types"
        defaultIndex={index}
        onTabChanged={tabIndex =>
          history.replace({ search: `?type=${DEFINITION_KINDS[tabIndex].path}` })
        }
        tabs={DEFINITION_KINDS.map(kind => ({
          label: kind.label,
          component: <DefinitionTable kind={kind} />,
        }))}
      />
    </KubeVelaInstallGuard>
  );
}
