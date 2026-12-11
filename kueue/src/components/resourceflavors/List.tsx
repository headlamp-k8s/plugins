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
import { ResourceFlavor } from '../../resources/resourceFlavor';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import { renderResourceFlavorLink } from '../common/KueueResourceLinks';

export default function ResourceFlavorList() {
  return (
    <KueueAdminResourceAccess
      resourceClass={ResourceFlavor}
      resourceLabel="ResourceFlavors"
      verb="list"
    >
      <ResourceListView
        title="Kueue ResourceFlavors"
        resourceClass={ResourceFlavor}
        columns={[
          {
            id: 'name',
            label: 'Name',
            getValue: (resourceFlavor: ResourceFlavor) => resourceFlavor.metadata.name,
            render: (resourceFlavor: ResourceFlavor) =>
              renderResourceFlavorLink(resourceFlavor.metadata.name, resourceFlavor.cluster),
          },
          {
            id: 'nodeLabels',
            label: 'Node Labels',
            getValue: (resourceFlavor: ResourceFlavor) => resourceFlavor.nodeLabelsDisplay,
          },
          {
            id: 'nodeTaints',
            label: 'Node Taints',
            getValue: (resourceFlavor: ResourceFlavor) => resourceFlavor.nodeTaintsDisplay,
          },
          {
            id: 'tolerations',
            label: 'Tolerations',
            getValue: (resourceFlavor: ResourceFlavor) => resourceFlavor.tolerationsDisplay,
          },
          {
            id: 'topology',
            label: 'Topology',
            getValue: (resourceFlavor: ResourceFlavor) => resourceFlavor.topologyName,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
