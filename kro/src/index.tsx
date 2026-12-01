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

import {
  registerMapSource,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import InstanceDetail from './components/instances/Detail';
import ResourceGraphDefinitionDetail from './components/resourcegraphdefinitions/Detail';
import ResourceGraphDefinitionList from './components/resourcegraphdefinitions/List';
import { kroMapSource } from './map/globalMapSource';
import { kroRouteNames, kroRoutePaths } from './utils/kroRoutes';

registerMapSource(kroMapSource);

registerSidebarEntry({
  parent: null,
  name: 'kro',
  label: 'kro',
  icon: 'mdi:graph-outline',
  url: kroRoutePaths.resourceGraphDefinitionsList,
});

registerSidebarEntry({
  parent: 'kro',
  name: 'kro-resourcegraphdefinitions',
  label: 'Resource Graph Definitions',
  url: kroRoutePaths.resourceGraphDefinitionsList,
});

registerRoute({
  path: kroRoutePaths.resourceGraphDefinitionsList,
  sidebar: 'kro-resourcegraphdefinitions',
  name: kroRouteNames.resourceGraphDefinitionsList,
  exact: true,
  component: () => <ResourceGraphDefinitionList />,
});

registerRoute({
  path: kroRoutePaths.resourceGraphDefinitionDetail,
  sidebar: 'kro-resourcegraphdefinitions',
  name: kroRouteNames.resourceGraphDefinitionDetail,
  exact: true,
  component: () => <ResourceGraphDefinitionDetail />,
});

registerRoute({
  path: kroRoutePaths.instanceDetail,
  sidebar: 'kro-resourcegraphdefinitions',
  name: kroRouteNames.instanceDetail,
  exact: true,
  component: () => <InstanceDetail />,
});

registerRoute({
  path: kroRoutePaths.clusterInstanceDetail,
  sidebar: 'kro-resourcegraphdefinitions',
  name: kroRouteNames.clusterInstanceDetail,
  exact: true,
  component: () => <InstanceDetail />,
});
