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

import { DetailsGrid } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { ProvisioningRequestConfig } from '../../resources/provisioningRequestConfig';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function ProvisioningRequestConfigDetail(props: {
  name?: string;
  cluster?: string;
}) {
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={ProvisioningRequestConfig}
      resourceLabel="ProvisioningRequestConfigs"
      verb="get"
      cluster={cluster}
    >
      <DetailsGrid
        resourceType={ProvisioningRequestConfig}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={config =>
          config
            ? [
                {
                  name: 'Provisioning Class',
                  value: config.provisioningClassName,
                },
                {
                  name: 'Parameters',
                  value: config.parametersDisplay,
                },
                {
                  name: 'Managed Resources',
                  value: config.managedResourcesDisplay,
                },
                {
                  name: 'Retry Strategy',
                  value: config.retryStrategyDisplay,
                },
                {
                  name: 'Pod Set Merge Policy',
                  value: config.podSetMergePolicyDisplay,
                },
                {
                  name: 'Pod Set Node Selectors',
                  value: config.podSetUpdatesDisplay,
                },
              ]
            : []
        }
      />
    </KueueAdminResourceAccess>
  );
}
