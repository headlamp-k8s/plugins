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
  Headlamp,
  registerPluginSettings,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import { PluginDetail } from './components/plugins/Detail';
import { PluginList } from './components/plugins/List';
import { Settings } from './components/plugins/Settings';

if (Headlamp.isRunningAsApp()) {
  registerSidebarEntry({
    name: 'catalog',
    url: '/plugin-catalog',
    icon: 'mdi:storefront',
    parent: '',
    label: 'Plugin Catalog',
    useClusterURL: false,
    sidebar: 'HOME',
  });

  registerRoute({
    path: '/plugin-catalog',
    component: () => <PluginList />,
    name: 'Plugin Catalog',
    sidebar: {
      item: 'catalog',
      sidebar: 'HOME',
    },
    exact: true,
    noAuthRequired: true,
    useClusterURL: false,
  });

  registerRoute({
    path: '/plugin-catalog/:repoName/:pluginName',
    component: () => <PluginDetail />,
    name: 'Plugin Info',
    sidebar: {
      item: 'catalog',
      sidebar: 'HOME',
    },
    exact: true,
    noAuthRequired: true,
    useClusterURL: false,
  });
}

registerPluginSettings('@headlamp-k8s/plugin-catalog', Settings);
