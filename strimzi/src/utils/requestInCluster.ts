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

type RequestParams = Parameters<typeof ApiProxy.request>[1];

/**
 * Sends a request to the cluster an object was listed from.
 *
 * With several clusters selected, `ApiProxy.request` goes to the first one, so an
 * action on a row from another cluster would read or change the object with the
 * same name in the wrong cluster. `cluster` is the Headlamp cluster of the object
 * (`KubeObject.cluster`), not its Kafka cluster.
 *
 * The cluster is only added when it is known: `ApiProxy.request` spreads `params`
 * over its own cluster, so `cluster: undefined` would drop the current cluster.
 *
 * @param cluster - Headlamp cluster of the object, if known.
 * @param path - API path of the request.
 * @param params - Request options, like the method and body.
 * @returns The response of the request.
 */
export function requestInCluster(
  cluster: string | undefined,
  path: string,
  params?: RequestParams
) {
  return ApiProxy.request(path, cluster ? { ...params, cluster } : params);
}
