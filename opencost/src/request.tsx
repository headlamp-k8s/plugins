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

import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';

const request = ApiProxy.request;

export async function isOpenCostInstalled(cluster?: string) {
  const queryParams = new URLSearchParams();
  queryParams.append('labelSelector', 'app.kubernetes.io/name=opencost');

  const response = await request(`/api/v1/services?${queryParams.toString()}`, {
    method: 'GET',
    ...(cluster ? { cluster } : {}),
  });

  if (response.items && response.items.length > 0) {
    // find the service with name http-ui
    const httpUIPort = response.items[0].spec.ports.filter(port => port.name === 'http-ui');
    return [
      true,
      `${response.items[0].metadata.name}:${httpUIPort[0].name}`,
      response.items[0].metadata.namespace,
    ];
  }
  return [false, null, null];
}

export function fetchOpencostData(
  namespace: string,
  serviceName: string,
  window: string,
  resource: string,
  accumulate: boolean,
  cluster?: string
) {
  const aggregate =
    resource === 'node' || resource === 'namespace' ? resource : `namespace,${resource}`;
  const url = `/api/v1/namespaces/${namespace}/services/${serviceName}/proxy/allocation?window=${window}&aggregate=${aggregate}&step=1d&accumulate=${accumulate.toString()}`;

  return request(url, cluster ? { cluster } : undefined).then(data => {
    return data;
  });
}
