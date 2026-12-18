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
import { Topology } from '../../resources/topology';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function TopologyList() {
  return (
    <KueueAdminResourceAccess
      resourceClass={Topology}
      resourceLabel="Topologies"
      verb="list"
      accessDescription="Kueue Topologies define node and hardware hierarchy levels for Topology-Aware Scheduling (TAS)."
    >
      <ResourceListView
        title="Kueue Topologies"
        resourceClass={Topology}
        columns={[
          'name',
          {
            id: 'levelsDisplay',
            label: 'Levels Hierarchy',
            getValue: (topology: Topology) => topology.levelsDisplay,
          },
          {
            id: 'levelsCount',
            label: 'Total Levels',
            getValue: (topology: Topology) => topology.levelsCount,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
