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

/** The kind a DomainMapping maps to when its ref does not say, which Knative defaults to Service. */
const DEFAULT_REF_KIND = 'Service';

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
        const ref = domainMapping.spec?.ref;
        const kind = ref?.kind ?? DEFAULT_REF_KIND;
        const namespace = ref?.namespace ?? domainMapping.getNamespace();
        return [
          { name: 'Domain', value: <TextValue value={domainMapping.host} /> },
          {
            name: 'Target',
            value:
              kind === DEFAULT_REF_KIND ? (
                <NamespacedResourceLink
                  routeName="kserviceDetails"
                  name={ref?.name}
                  namespace={namespace}
                  cluster={domainMapping.cluster}
                />
              ) : (
                <TextValue value={ref?.name} title={`${kind} ${ref?.name ?? ''}`} />
              ),
          },
          { name: 'Target Kind', value: <TextValue value={kind} /> },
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
