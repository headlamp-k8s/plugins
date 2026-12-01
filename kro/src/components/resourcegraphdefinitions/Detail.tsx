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
import { useParams } from 'react-router-dom';
// embedded template DAG (native GraphView when available, local fallback otherwise)
import TemplateGraphSection from '../../map/TemplateGraphSection';
import ViewInMapLink from '../../map/ViewInMapLink';
import { ResourceGraphDefinition } from '../../resources/resourceGraphDefinition';
import {
  ComposedResource,
  flattenSimpleSchema,
  getComposedResources,
} from '../../resources/rgdGraph';
import InstancesSection from '../instances/InstancesSection';
import NewInstanceButton from '../instances/NewInstanceButton';
import { KroStateLabel } from './common';

/**
 * Build the "Composed Resources" section: every resource in the graph
 * with kind, dependencies, and external/conditional annotations.
 *
 * @param rgd - The RGD being displayed.
 * @returns A DetailsGrid section, or null when the RGD has no resources.
 */
function getComposedResourcesSection(rgd: ResourceGraphDefinition) {
  const resources = getComposedResources(rgd.jsonData);
  if (resources.length === 0) {
    return null;
  }
  return {
    id: 'kro-composed-resources',
    section: (
      <SectionBox title="Composed Resources">
        <SimpleTable
          columns={[
            {
              label: 'ID',
              getter: (resource: ComposedResource) => resource.id,
            },
            {
              label: 'Kind',
              getter: (resource: ComposedResource) =>
                resource.external ? `${resource.kind} (external, read-only)` : resource.kind,
            },
            {
              label: 'API Version',
              getter: (resource: ComposedResource) => resource.apiVersion,
            },
            {
              label: 'Depends On',
              getter: (resource: ComposedResource) => resource.dependencies.join(', ') || '-',
            },
            {
              label: 'Conditional',
              getter: (resource: ComposedResource) => (resource.conditional ? 'Yes' : ''),
            },
          ]}
          data={resources}
        />
      </SectionBox>
    ),
  };
}

/**
 * Build the "Schema" section: the flattened SimpleSchema spec and
 * status fields.
 *
 * @param rgd - The RGD being displayed.
 * @returns A DetailsGrid section, or null when the schema is empty.
 */
function getSchemaSection(rgd: ResourceGraphDefinition) {
  const specFields = flattenSimpleSchema(rgd.spec.schema?.spec);
  const statusFields = flattenSimpleSchema(rgd.spec.schema?.status);
  if (specFields.length === 0 && statusFields.length === 0) {
    return null;
  }
  return {
    id: 'kro-schema',
    section: (
      <SectionBox title="Schema">
        <SimpleTable
          columns={[
            { label: 'Field', getter: row => row.path },
            { label: 'Definition', getter: row => row.definition },
            { label: 'Role', getter: row => row.role },
          ]}
          data={[
            ...specFields.map(field => ({ ...field, role: 'spec' })),
            ...statusFields.map(field => ({ ...field, role: 'status' })),
          ]}
        />
      </SectionBox>
    ),
  };
}

/**
 * Build the conditions section from the RGD's status conditions.
 *
 * @param rgd - The RGD being displayed.
 * @returns A DetailsGrid section, or null when there are no conditions.
 */
function getConditionsSection(rgd: ResourceGraphDefinition) {
  if (!rgd.status.conditions?.length) {
    return null;
  }
  return {
    id: 'kro-conditions',
    section: <ConditionsSection resource={rgd.jsonData} />,
  };
}

/**
 * Detail page for one ResourceGraphDefinition: info card with the
 * generated API, a New Instance action, conditions, instances,
 * composed resources, and the SimpleSchema summary.
 *
 * @returns The RGD detail view.
 */
export default function ResourceGraphDefinitionDetail() {
  const { name } = useParams<{ name: string }>();

  return (
    <DetailsGrid
      resourceType={ResourceGraphDefinition}
      name={name}
      withEvents
      actions={(rgd: ResourceGraphDefinition | null) =>
        rgd ? [<NewInstanceButton key="kro-new-instance" rgd={rgd} />] : []
      }
      extraInfo={(rgd: ResourceGraphDefinition | null) =>
        rgd && [
          {
            name: 'State',
            value: <KroStateLabel state={rgd.state} />,
          },
          {
            name: 'Generated Kind',
            value: rgd.generatedKind,
          },
          {
            name: 'Generated API Version',
            value: rgd.generatedApiVersion,
          },
          {
            name: 'Map',
            value: <ViewInMapLink nodeId={rgd.metadata.uid} />,
          },
        ]
      }
      extraSections={(rgd: ResourceGraphDefinition | null) =>
        rgd
          ? [
              getConditionsSection(rgd),
              // embedded template DAG (native GraphView when available)
              {
                id: 'kro-template-graph',
                section: <TemplateGraphSection rgd={rgd} />,
              },
              {
                id: 'kro-instances',
                section: <InstancesSection rgd={rgd} />,
              },
              getComposedResourcesSection(rgd),
              getSchemaSection(rgd),
            ].filter(Boolean)
          : []
      }
    />
  );
}
