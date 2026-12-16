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
import { MultiKueueConfig } from '../../resources/multiKueueConfig';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function MultiKueueConfigList() {
  return (
    <KueueAdminResourceAccess
      resourceClass={MultiKueueConfig}
      resourceLabel="MultiKueueConfigs"
      verb="list"
    >
      <ResourceListView
        title="Kueue MultiKueueConfigs"
        resourceClass={MultiKueueConfig}
        columns={[
          'name',
          {
            id: 'clusters',
            label: 'Clusters (priority order)',
            getValue: (config: MultiKueueConfig) => config.clustersDisplay,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
