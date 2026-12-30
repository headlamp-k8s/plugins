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

import { registerRoute, registerSidebarEntry } from '@kinvolk/headlamp-plugin/lib';
import ApplicationDetail from './components/applications/Detail';
import ApplicationList from './components/applications/List';
import DefinitionDetail from './components/definitions/Detail';
import DefinitionList from './components/definitions/List';
import ApplicationRevisionDetail from './components/revisions/Detail';
import { Application } from './resources/application';
import { ApplicationRevision } from './resources/applicationRevision';
import { DEFINITION_KINDS } from './resources/definition';

/** URL of the Applications list; Application details pages are below it. */
const APPLICATIONS_PATH = '/kubevela/applications';
/** URL of the Definitions page; definition details pages are below it. */
const DEFINITIONS_PATH = '/kubevela/definitions';

registerSidebarEntry({
  parent: null,
  name: 'kubevela',
  label: 'KubeVela',
  icon: 'mdi:sail-boat',
  url: APPLICATIONS_PATH,
});

registerSidebarEntry({
  parent: 'kubevela',
  name: 'kubevela-applications',
  label: 'Applications',
  url: APPLICATIONS_PATH,
});

registerRoute({
  path: APPLICATIONS_PATH,
  sidebar: 'kubevela-applications',
  name: 'kubevela-applications',
  exact: true,
  component: () => <ApplicationList />,
});

registerRoute({
  path: `${APPLICATIONS_PATH}/:namespace/:name`,
  sidebar: 'kubevela-applications',
  name: Application.detailsRoute,
  exact: true,
  component: () => <ApplicationDetail />,
});

registerRoute({
  path: '/kubevela/applicationrevisions/:namespace/:name',
  sidebar: 'kubevela-applications',
  name: ApplicationRevision.detailsRoute,
  exact: true,
  component: () => <ApplicationRevisionDetail />,
});

registerSidebarEntry({
  parent: 'kubevela',
  name: 'kubevela-definitions',
  label: 'Definitions',
  url: DEFINITIONS_PATH,
});

registerRoute({
  path: DEFINITIONS_PATH,
  sidebar: 'kubevela-definitions',
  name: 'kubevela-definitions',
  exact: true,
  component: () => <DefinitionList />,
});

DEFINITION_KINDS.forEach(kind => {
  registerRoute({
    path: `${DEFINITIONS_PATH}/${kind.path}/:namespace/:name`,
    sidebar: 'kubevela-definitions',
    name: kind.resourceClass.detailsRoute,
    exact: true,
    component: () => <DefinitionDetail kind={kind} />,
  });
});
