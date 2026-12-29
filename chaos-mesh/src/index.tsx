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
  registerDetailsViewSectionsProcessor,
  registerRoute,
  registerSidebarEntry,
  registerSidebarEntryFilter,
  Router,
  Utils,
} from '@kinvolk/headlamp-plugin/lib';
import { matchPath } from 'react-router-dom';
import { onDiscoveryChange, sidebarInstalled } from './discovery';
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

// Resolve the full cluster group even when the mobile app bar is collapsed.
onDiscoveryChange(() => registerSidebarEntry(root));
registerSidebarEntryFilter(entry => {
  if (entry.name !== root.name && entry.parent !== root.name) return entry;
  const route = Router.createRouteURL(listRoute);
  const match = matchPath<{ cluster: string }>(route, Utils.getClusterPrefixedPath());
  return match && sidebarInstalled(match.params.cluster.split('+')) ? entry : null;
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
