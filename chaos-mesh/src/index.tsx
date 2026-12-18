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
  DefaultDetailsViewSection,
  K8s,
  registerAppBarAction,
  registerDetailsViewSectionsProcessor,
  registerRoute,
  registerSidebarEntry,
  registerSidebarEntryFilter,
  Utils,
} from '@kinvolk/headlamp-plugin/lib';
import { useEffect } from 'react';
import { useDiscovery } from './discovery';
import { ExperimentDetail } from './ExperimentDetail';
import { ExperimentList } from './ExperimentList';
import { workloadKinds } from './matching';
import { listPath, listRoute, resources } from './resources';
import { WorkloadExperiments } from './WorkloadExperiments';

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
    component: () => <ExperimentDetail Resource={Resource} />,
  });
});

registerDetailsViewSectionsProcessor(function addChaosMeshExperiments(resource, sections) {
  if (!resource || !workloadKinds.includes(resource.kind)) return sections;
  const id = 'chaos-mesh-workload-experiments';
  const index = sections.findIndex(
    section =>
      section &&
      typeof section === 'object' &&
      'id' in section &&
      section.id === DefaultDetailsViewSection.METADATA
  );
  const result = [...sections];
  result.splice(index < 0 ? result.length : index + 1, 0, {
    id,
    section: <WorkloadExperiments resource={resource} />,
  });
  return result;
});
