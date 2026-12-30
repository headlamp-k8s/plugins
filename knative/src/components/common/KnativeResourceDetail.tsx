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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { DetailsGrid, type NameValueTableRow } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import type { KubeObjectClass } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useKnativeInstalled } from '../../hooks/useKnativeInstalled';
import type { ConditionedStatus } from '../../resources/knative/conditionedResource';
import ConditionsSection from './ConditionsSection';
import { NotInstalledBanner } from './NotInstalledBanner';

/**
 * Shows the detail page of a Knative resource: its metadata, the caller's rows, its conditions,
 * the caller's sections and its events, or a banner when the Knative component it belongs to is
 * not installed in the cluster the page is for. A cluster-scoped kind is loaded without the namespace
 * that a link may put in the route.
 *
 * @param props - The resource class to load, and the rows and sections to show once the resource
 * is loaded.
 * @returns The detail page, or the banner.
 */
export function KnativeResourceDetail<
  T extends KubeObjectClass & (abstract new (...args: never[]) => { status?: ConditionedStatus })
>({
  component,
  resourceType,
  extraInfo,
  extraSections,
}: {
  /** The Knative component the resource belongs to, which decides the not-installed banner. */
  component: 'eventing' | 'serving';
  /** The resource class to load. */
  resourceType: T;
  /** Builds the rows shown below the metadata. */
  extraInfo: (item: InstanceType<T>) => NameValueTableRow[];
  /** Builds the sections shown after the conditions, each with an `id` unique on the page. */
  extraSections?: (item: InstanceType<T>) => {
    /** Identifies the section on the page. */
    id: string;
    /** The section's content. */
    section: ReactNode;
  }[];
}) {
  const { name, namespace } = useParams<{ namespace?: string; name: string }>();
  const cluster = K8s.useCluster();
  const { isKnativeInstalled, isKnativeCheckLoading } = useKnativeInstalled(
    component,
    cluster ? [cluster] : []
  );

  if (!isKnativeInstalled) {
    return <NotInstalledBanner isLoading={isKnativeCheckLoading} component={component} />;
  }

  return (
    <DetailsGrid
      resourceType={resourceType}
      name={name}
      namespace={resourceType.isNamespaced ? namespace : undefined}
      cluster={cluster ?? undefined}
      withEvents
      extraInfo={item => (item ? extraInfo(item) : null)}
      extraSections={item => {
        if (!item) return [];
        const conditions = item.status?.conditions;
        const extra = extraSections?.(item) ?? [];
        if (!conditions) return extra;
        return [
          {
            id: `knative.${resourceType.kind.toLowerCase()}-conditions`,
            section: <ConditionsSection conditions={conditions} />,
          },
          ...extra,
        ];
      }}
    />
  );
}
