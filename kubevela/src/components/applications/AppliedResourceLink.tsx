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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { Link } from '@kinvolk/headlamp-plugin/lib/components/common';
import { AppliedResource } from '../../resources/applicationStatus';

/** Constructor of a Headlamp resource class. */
type ResourceClass = new (jsonData: K8s.cluster.KubeObjectInterface) => K8s.cluster.KubeObject;

/**
 * Links an applied resource to its Headlamp details page. Resources in
 * other clusters, and kinds Headlamp has no class for, are shown as plain
 * text.
 *
 * @param props.resource - The resource from `status.appliedResources`.
 * @returns A link, or the resource name.
 */
export function AppliedResourceLink(props: { resource: AppliedResource }) {
  const { resource } = props;
  const isLocal = !resource.cluster || resource.cluster === 'local';
  const ResourceType = K8s.ResourceClasses[
    resource.kind as keyof typeof K8s.ResourceClasses
  ] as unknown as ResourceClass | undefined;

  if (!isLocal || !ResourceType) {
    return <>{resource.name}</>;
  }

  const kubeObject = new ResourceType({
    apiVersion: resource.apiVersion,
    kind: resource.kind,
    metadata: { name: resource.name, namespace: resource.namespace },
  } as K8s.cluster.KubeObjectInterface);

  return <Link kubeObject={kubeObject}>{resource.name}</Link>;
}
