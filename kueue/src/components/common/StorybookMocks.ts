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

/**
 * Storybook mocks for the Kueue resource classes used by the stories.
 *
 * The List and Detail components fetch through the resource class hooks
 * (useList/useGet) and check access through getAuthorization, so patching
 * those on the class lets the real components render fixture data without a
 * cluster. Import this module (via TestProvider) before rendering a story.
 *
 * The installation check in KueueAdminResourceAccess is not mocked: it asks
 * the Headlamp backend for the Kueue API group and only a 404 counts as
 * "not installed", so in Storybook the request fails another way and the
 * page renders.
 */

import { ClusterQueue, KubeClusterQueue } from '../../resources/clusterQueue';
import { KubeResourceFlavor, ResourceFlavor } from '../../resources/resourceFlavor';
import { allResourceFlavors, teamAClusterQueue } from '../resourceflavors/__fixtures__/mockData';

let resourceFlavors: KubeResourceFlavor[] = allResourceFlavors;

/** Choose the ResourceFlavors the stories render, e.g. [] for the empty state. */
export function setStorybookResourceFlavors(items: KubeResourceFlavor[]) {
  resourceFlavors = items;
}

function createUseListMock<T extends { metadata: { name: string } }>(
  cls: new (item: T) => unknown,
  getItems: () => T[]
) {
  return function useListMock() {
    const items = getItems().map(item => new cls(item));
    return {
      items,
      errors: null,
      error: null,
      clusterResults: {},
      isError: false,
      isLoading: false,
      isFetching: false,
      isSuccess: true,
      *[Symbol.iterator]() {
        yield items;
        yield null;
      },
    };
  };
}

function createUseGetMock<T extends { metadata: { name: string } }>(
  cls: new (item: T) => unknown,
  getItems: () => T[]
) {
  return function useGetMock(name: string) {
    const item = getItems().find(candidate => candidate.metadata.name === name);
    const data = item ? new cls(item) : null;
    return {
      data,
      error: null,
      isError: false,
      isLoading: false,
      isFetching: false,
      isSuccess: true,
      status: 'success',
      *[Symbol.iterator]() {
        yield data;
        yield null;
      },
    };
  };
}

const clusterQueues: KubeClusterQueue[] = [teamAClusterQueue];

(ResourceFlavor as any).useList = createUseListMock(ResourceFlavor, () => resourceFlavors);
(ResourceFlavor as any).useGet = createUseGetMock(ResourceFlavor, () => resourceFlavors);
(ResourceFlavor as any).getAuthorization = async () => ({ status: { allowed: true } });

// Only the detail page's related ClusterQueues section reads ClusterQueues,
// and it lists them, so useList is the only hook to mock.
(ClusterQueue as any).useList = createUseListMock(ClusterQueue, () => clusterQueues);
