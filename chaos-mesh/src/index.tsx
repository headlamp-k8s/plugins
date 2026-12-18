/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import flaskOutline from '@iconify/icons-mdi/flask-outline';
import {
  K8s,
  registerAppBarAction,
  registerRoute,
  registerSidebarEntry,
  registerSidebarEntryFilter,
  Utils,
} from '@kinvolk/headlamp-plugin/lib';
import { DetailsGrid, EmptyContent, Loader } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useDiscovery } from './discovery';
import { ExperimentList } from './ExperimentList';
import { listPath, listRoute, resources } from './resources';

const root = {
  parent: null,
  name: 'chaos-mesh',
  label: 'Chaos Mesh',
  icon: flaskOutline,
  url: listPath,
};

// Sidebar filters are synchronous. Keep discovery mounted outside the routes
// so first-time visitors can find the plugin and cluster switches refresh it.
let visibleFor = '';
registerSidebarEntryFilter(entry => {
  if (entry.name !== root.name && entry.parent !== root.name) return entry;
  return visibleFor && visibleFor === Utils.getCluster() ? entry : null;
});
registerAppBarAction(function ChaosMeshDiscovery() {
  const clusters = K8s.useSelectedClusters();
  const { installed } = useDiscovery(clusters);
  const active = installed ? clusters[0] : '';
  useEffect(() => {
    visibleFor = active;
    registerSidebarEntry(root);
  }, [active]);
  return null;
});
registerSidebarEntry(root);
registerSidebarEntry({ parent: root.name, name: listRoute, label: 'Experiments', url: listPath });

registerRoute({
  path: listPath,
  name: listRoute,
  sidebar: listRoute,
  exact: true,
  component: ExperimentList,
});

resources.forEach(Resource => {
  registerRoute({
    path: `${listPath}/${Resource.apiName}/:namespace/:name`,
    name: Resource.detailsRoute,
    sidebar: listRoute,
    exact: true,
    component: function ExperimentDetail() {
      const { namespace, name } = useParams<{ namespace: string; name: string }>();
      const cluster = K8s.useCluster();
      const discovery = useDiscovery(cluster ? [cluster] : []);
      if (discovery.loading) return <Loader title="" />;
      if (!discovery.clustersFor(Resource.apiName).length) {
        return <EmptyContent>Chaos Mesh resource unavailable.</EmptyContent>;
      }
      return (
        <DetailsGrid
          key={JSON.stringify([cluster, namespace, name])}
          resourceType={Resource}
          namespace={namespace}
          name={name}
          noDefaultActions
          withEvents
        />
      );
    },
  });
});
