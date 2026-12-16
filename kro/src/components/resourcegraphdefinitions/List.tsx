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
import { ResourceGraphDefinition } from '../../resources/resourceGraphDefinition';
import KroInstallGuard from '../common/KroInstallGuard';
import { KroStateLabel } from './common';

/**
 * Sidebar list page for ResourceGraphDefinitions: name, generated
 * kind/apiVersion, state, and age, live via watches. Wrapped in the
 * install guard so kro-less clusters get an install pointer.
 *
 * @returns The RGD list view.
 */
export default function ResourceGraphDefinitionList() {
  return (
    <KroInstallGuard>
      <ResourceListView
        title="Resource Graph Definitions"
        resourceClass={ResourceGraphDefinition}
        columns={[
          'name',
          {
            id: 'kind',
            label: 'Kind',
            getValue: (rgd: ResourceGraphDefinition) => rgd.generatedKind,
          },
          {
            id: 'apiVersion',
            label: 'API Version',
            getValue: (rgd: ResourceGraphDefinition) => rgd.generatedApiVersion,
          },
          {
            id: 'state',
            label: 'State',
            getValue: (rgd: ResourceGraphDefinition) => rgd.state,
            render: (rgd: ResourceGraphDefinition) => <KroStateLabel state={rgd.state} />,
          },
          'age',
        ]}
      />
    </KroInstallGuard>
  );
}
