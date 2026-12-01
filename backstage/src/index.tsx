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
  registerDetailsViewHeaderActionsProcessor,
  registerPluginSettings,
} from '@kinvolk/headlamp-plugin/lib';
import { BackstageButton } from './components/BackstageButton/BackstageButton';
import { Settings } from './components/Settings/Settings';

registerDetailsViewHeaderActionsProcessor((resource, actions) => {
  const labels = resource?.metadata?.labels || {};
  const backstageLabels = Object.entries(labels).filter(([key]) => key.startsWith('backstage.io/'));

  const kubernetesId = backstageLabels.find(
    ([key]) => key === 'backstage.io/kubernetes-id'
  )?.[1] as string;
  const namespace =
    (backstageLabels.find(([key]) => key === 'backstage.io/kubernetes-namespace')?.[1] as string) ||
    'default';

  if (kubernetesId && namespace) {
    actions.unshift({
      id: 'open-with-backstage',
      action: <BackstageButton kubernetesId={kubernetesId} namespace={namespace} />,
    });
  }

  return actions;
});

registerPluginSettings('@headlamp-k8s/backstage', Settings, true);
