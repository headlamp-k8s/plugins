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
import { VolcanoNamespaceQueue } from './resources/namespacequeue';
import {
  getApiPath,
  hasApiResource,
  volcanoFlowApiVersion,
  volcanoJobApiVersion,
  volcanoSchedulingApiVersion,
} from './utils/volcanoApi';

async function areApiGroupsInstalled(apiPaths: string[]): Promise<boolean> {
  try {
    const responses = await Promise.all(
      apiPaths.map(apiPath => ApiProxy.request(apiPath, { method: 'GET' }))
    );

    return responses.every(response => !!response);
  } catch (error) {
    return false;
  }
}

export async function isVolcanoCoreInstalled(): Promise<boolean> {
  return areApiGroupsInstalled([
    getApiPath(volcanoSchedulingApiVersion),
    getApiPath(volcanoJobApiVersion),
  ]);
}

export async function isVolcanoFlowInstalled(): Promise<boolean> {
  return areApiGroupsInstalled([getApiPath(volcanoFlowApiVersion)]);
}

/**
 * Checks that the cluster serves the NamespaceQueue CRD. The scheduling API group alone is not
 * enough because NamespaceQueue is only part of recent Volcano builds.
 *
 * @param cluster Cluster to probe. Defaults to the current cluster when omitted.
 * @returns `true` when the cluster serves the NamespaceQueue resource.
 */
export async function isVolcanoNamespaceQueueInstalled(cluster?: string): Promise<boolean> {
  try {
    const resourceList = await ApiProxy.request(getApiPath(volcanoSchedulingApiVersion), {
      method: 'GET',
      cluster,
    });

    return hasApiResource(resourceList, VolcanoNamespaceQueue.apiName);
  } catch (error) {
    return false;
  }
}
