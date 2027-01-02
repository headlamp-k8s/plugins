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
import { VolcanoPodGroup } from '../../resources/podgroup';
import { getPodGroupStatusColor } from '../../utils/status';
import { volcanoRouteNames } from '../../utils/volcanoRoutes';
import { VolcanoCoreInstallCheck } from '../common/CommonComponents';

/**
 * Renders the Volcano PodGroups list page.
 *
 * @returns PodGroups resource list view.
 */
export default function PodGroupList() {
  return (
    <VolcanoCoreInstallCheck>
      <ResourceListView
        title="Volcano PodGroups"
        resourceClass={VolcanoPodGroup}
        columns={[
          'name',
          'namespace',
          {
            id: 'status',
            label: 'Status',
            getValue: (podGroup: VolcanoPodGroup) => podGroup.phase,
            render: (podGroup: VolcanoPodGroup) => (
              <StatusLabel status={getPodGroupStatusColor(podGroup.phase)}>
                {podGroup.phase}
              </StatusLabel>
            ),
          },
          {
            id: 'min-member',
            label: 'Min Member',
            getValue: (podGroup: VolcanoPodGroup) => podGroup.minMember,
          },
          {
            id: 'running',
            label: 'Running',
            getValue: (podGroup: VolcanoPodGroup) => podGroup.runningCount,
          },
          {
            id: 'queue',
            label: 'Queue',
            getValue: (podGroup: VolcanoPodGroup) => podGroup.queue,
            render: (podGroup: VolcanoPodGroup) => (
              <Link
                routeName={volcanoRouteNames.queueDetail}
                params={{ name: podGroup.queue }}
                activeCluster={podGroup.cluster}
              >
                {podGroup.queue}
              </Link>
            ),
          },
          'age',
        ]}
      />
    </VolcanoCoreInstallCheck>
  );
}
