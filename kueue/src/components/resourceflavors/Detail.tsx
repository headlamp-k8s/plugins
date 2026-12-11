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

import { Icon } from '@iconify/react';
import { Activity } from '@kinvolk/headlamp-plugin/lib';
import { DetailsGrid } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { useParams } from 'react-router-dom';
import { ResourceFlavor } from '../../resources/resourceFlavor';
import { getKueueActivityId } from '../../utils/kueueActivity';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import { FlavorClusterQueuesSection } from '../common/RelatedResources';

/** Open a ResourceFlavor's details in a side panel instead of navigating away. */
export function openResourceFlavorActivity(name: string, cluster?: string) {
  Activity.launch({
    id: getKueueActivityId('resourceflavor', cluster, name),
    location: 'split-right',
    icon: <Icon icon="mdi:cube-outline" />,
    title: name,
    cluster,
    content: <ResourceFlavorDetail name={name} cluster={cluster} />,
  });
}

export default function ResourceFlavorDetail(props: { name?: string; cluster?: string }) {
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={ResourceFlavor}
      resourceLabel="ResourceFlavors"
      verb="get"
      cluster={cluster}
    >
      <DetailsGrid
        resourceType={ResourceFlavor}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={resourceFlavor =>
          resourceFlavor
            ? [
                {
                  name: 'Node Labels',
                  value: resourceFlavor.nodeLabelsDisplay,
                },
                {
                  name: 'Node Taints',
                  value: resourceFlavor.nodeTaintsDisplay,
                },
                {
                  name: 'Tolerations',
                  value: resourceFlavor.tolerationsDisplay,
                },
                {
                  name: 'Topology',
                  value: resourceFlavor.topologyName,
                },
              ]
            : []
        }
        extraSections={resourceFlavor =>
          resourceFlavor
            ? [
                {
                  id: 'flavor-cluster-queues',
                  section: (
                    <FlavorClusterQueuesSection
                      flavorName={resourceFlavor.metadata.name}
                      cluster={resourceFlavor.cluster}
                    />
                  ),
                },
              ]
            : []
        }
      />
    </KueueAdminResourceAccess>
  );
}
