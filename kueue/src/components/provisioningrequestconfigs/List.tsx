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
import { ProvisioningRequestConfig } from '../../resources/provisioningRequestConfig';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function ProvisioningRequestConfigList() {
  return (
    <KueueAdminResourceAccess
      resourceClass={ProvisioningRequestConfig}
      resourceLabel="ProvisioningRequestConfigs"
      verb="list"
    >
      <ResourceListView
        title="Kueue ProvisioningRequestConfigs"
        resourceClass={ProvisioningRequestConfig}
        columns={[
          'name',
          {
            id: 'provisioningClassName',
            label: 'Provisioning Class',
            getValue: (config: ProvisioningRequestConfig) => config.provisioningClassName,
          },
          {
            id: 'managedResources',
            label: 'Managed Resources',
            getValue: (config: ProvisioningRequestConfig) => config.managedResourcesDisplay,
          },
          {
            id: 'retryStrategy',
            label: 'Retry Strategy',
            getValue: (config: ProvisioningRequestConfig) => config.retryStrategyDisplay,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
