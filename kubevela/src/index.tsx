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
import { Application } from './resources/application';

const APPLICATIONS_PATH = '/kubevela/applications';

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
