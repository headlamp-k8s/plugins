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

import { Icon } from '@iconify/react';
import {
  registerKindIcon,
  registerKubeObjectGlance,
  registerMapSource,
} from '@kinvolk/headlamp-plugin/lib';
import { QueueGlance } from './components/map/QueueGlance';
import { volcanoSource } from './mapView';
import { volcanoJobApiGroup, volcanoSchedulingApiGroup } from './utils/volcanoApi';
import { volcanoIconColor, volcanoIconName } from './volcanoIcon';

const volcanoKindIcon = {
  icon: <Icon icon={volcanoIconName} width="70%" height="70%" />,
  color: volcanoIconColor,
};

export function registerVolcanoMapExtensions() {
  registerMapSource(volcanoSource);
  registerKubeObjectGlance({ id: 'volcano-queue-glance', component: QueueGlance });

  registerKindIcon('Job', volcanoKindIcon, volcanoJobApiGroup);
  registerKindIcon('Queue', volcanoKindIcon, volcanoSchedulingApiGroup);
  registerKindIcon('PodGroup', volcanoKindIcon, volcanoSchedulingApiGroup);
}
