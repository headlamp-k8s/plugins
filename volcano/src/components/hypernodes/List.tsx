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
import { VolcanoHyperNode } from '../../resources/hypernode';
import { VolcanoTopologyInstallCheck } from '../common/CommonComponents';

/**
 * Renders the Volcano HyperNodes list page.
 *
 * @returns HyperNodes resource list view.
 */
export default function HyperNodeList() {
  return (
    <VolcanoTopologyInstallCheck>
      <ResourceListView
        title="Volcano HyperNodes"
        resourceClass={VolcanoHyperNode}
        columns={[
          'name',
          {
            id: 'tier',
            label: 'Tier',
            getValue: (hyperNode: VolcanoHyperNode) => hyperNode.tier,
          },
          {
            id: 'tierName',
            label: 'Tier Name',
            getValue: (hyperNode: VolcanoHyperNode) => hyperNode.tierName || '-',
          },
          {
            id: 'nodeCount',
            label: 'Node Count',
            getValue: (hyperNode: VolcanoHyperNode) => hyperNode.nodeCount,
          },
          'age',
        ]}
      />
    </VolcanoTopologyInstallCheck>
  );
}
