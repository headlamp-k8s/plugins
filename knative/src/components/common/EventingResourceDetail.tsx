/*
 * Copyright 2025 The Kubernetes Authors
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

import type { KubeObjectClass } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import type { ConditionedStatus } from '../../resources/knative/conditionedResource';
import { KnativeResourceDetail } from './KnativeResourceDetail';

/**
 * Shows the detail page of a Knative Eventing resource.
 *
 * @param props - The props of {@link KnativeResourceDetail}, without the component it names.
 * @returns The detail page, or the not-installed banner.
 */
export function EventingResourceDetail<
  T extends KubeObjectClass & (abstract new (...args: never[]) => { status?: ConditionedStatus })
>(props: Omit<Parameters<typeof KnativeResourceDetail<T>>[0], 'component'>) {
  return <KnativeResourceDetail {...props} component="eventing" />;
}
