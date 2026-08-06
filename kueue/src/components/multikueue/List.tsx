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

import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import { MultiKueueCluster } from '../../resources/multiKueueCluster';
import { renderMultiKueueConnectionStatus } from '../../resources/multiKueueClusterFormatters';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function MultiKueueClusterList() {
  return (
    <KueueAdminResourceAccess
      resourceClass={MultiKueueCluster}
      resourceLabel="MultiKueueClusters"
      verb="list"
    >
      <ResourceListView
        title="MultiKueue Clusters"
        resourceClass={MultiKueueCluster}
        columns={[
          'name',
          {
            id: 'kubeConfigLocation',
            label: 'KubeConfig Location',
            getValue: (cluster: MultiKueueCluster) => cluster.kubeConfigLocation,
          },
          {
            id: 'locationType',
            label: 'Location Type',
            getValue: (cluster: MultiKueueCluster) => cluster.kubeConfigType,
          },
          {
            id: 'connectionStatus',
            label: 'Connection Status',
            getValue: (cluster: MultiKueueCluster) =>
              renderMultiKueueConnectionStatus(cluster.activeCondition),
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
