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

import { KnativeDomainMapping } from '../../resources/knative';
import { KnativeResourceDetail } from '../common/KnativeResourceDetail';
import { NamespacedResourceLink, TextValue } from '../common/ResourceListCells';

/** The API group of the Knative Services a DomainMapping may map a domain to. */
const SERVING_GROUP = 'serving.knative.dev';

/** A reference to the resource a DomainMapping maps its domain to. */
type TargetRef = {
  apiVersion?: string;
  group?: string;
  kind?: string;
  name: string;
  namespace?: string;
};

/**
 * The API group a reference names, either directly or through its apiVersion. A core Kubernetes
 * resource has the empty group, and a reference that names neither has no group to resolve.
 *
 * @param ref - The reference to read.
 * @returns The group, or undefined when the reference does not say.
 */
function groupOf(ref?: TargetRef): string | undefined {
  if (ref?.group !== undefined) {
    return ref.group;
  }
  if (!ref?.apiVersion) {
    return undefined;
  }
  const [group] = ref.apiVersion.split('/');
  return ref.apiVersion.includes('/') ? group : '';
}

/**
 * The page that shows the target of a DomainMapping. Both a Knative Service and a Kubernetes
 * Service satisfy the contract Knative requires of a target, and they are different resources, so
 * the group decides which page the target links to.
 *
 * @param ref - The reference to the target.
 * @returns The route name, or undefined when no page is known for the target.
 */
function targetRouteName(ref?: TargetRef): string | undefined {
  if (ref?.kind !== 'Service') {
    return undefined;
  }
  const group = groupOf(ref);
  if (group === SERVING_GROUP) {
    return 'kserviceDetails';
  }
  return group === '' ? 'service' : undefined;
}

/**
 * Shows one Knative DomainMapping: the domain it serves, the resource it maps to, the Secret that
 * holds its certificate and the URL Knative resolved, with its conditions.
 *
 * @returns The DomainMapping detail page.
 */
export function DomainMappingDetail() {
  return (
    <KnativeResourceDetail
      component="serving"
      resourceType={KnativeDomainMapping}
      extraInfo={domainMapping => {
        const ref: TargetRef | undefined = domainMapping.spec?.ref;
        const group = groupOf(ref);
        const routeName = targetRouteName(ref);
        const namespace = ref?.namespace ?? domainMapping.getNamespace();
        return [
          { name: 'Domain', value: <TextValue value={domainMapping.host} /> },
          {
            name: 'Target',
            value: routeName ? (
              <NamespacedResourceLink
                routeName={routeName}
                name={ref?.name}
                namespace={namespace}
                cluster={domainMapping.cluster}
              />
            ) : (
              <TextValue value={ref?.name} title={`${ref?.kind ?? ''} ${ref?.name ?? ''}`.trim()} />
            ),
          },
          {
            name: 'Target Kind',
            value: <TextValue value={group ? `${ref?.kind} (${group})` : ref?.kind} />,
          },
          {
            name: 'TLS Secret',
            value: (
              <NamespacedResourceLink
                routeName="secret"
                name={domainMapping.tlsSecretName}
                namespace={domainMapping.getNamespace()}
                cluster={domainMapping.cluster}
              />
            ),
          },
          { name: 'URL', value: <TextValue value={domainMapping.readyUrl} /> },
        ];
      }}
    />
  );
}
