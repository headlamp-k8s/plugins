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
import type {
  KubeObject,
  KubeObjectInterface,
  KubeOwnerReference,
} from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { Fragment } from 'react';
import { renderParentNameDisplay } from '../../resources/cohortFormatters';
import { kueueRouteNames } from '../../utils/kueueRoutes';

/** Render an AdmissionCheck reference as a detail-page link when present. */
export function renderAdmissionCheckLink(admissionCheckName?: string, cluster?: string) {
  if (!admissionCheckName) {
    return '-';
  }

  return (
    <Link
      routeName={kueueRouteNames.admissionCheckDetail}
      params={{ name: admissionCheckName }}
      activeCluster={cluster}
    >
      {admissionCheckName}
    </Link>
  );
}

/** Render a Cohort reference as a detail-page link when present. */
export function renderCohortLink(cohortName?: string, cluster?: string) {
  if (!cohortName) {
    return '-';
  }

  return (
    <Link
      routeName={kueueRouteNames.cohortDetail}
      params={{ name: cohortName }}
      activeCluster={cluster}
    >
      {cohortName}
    </Link>
  );
}

/** Render a parent Cohort reference, using Root when this Cohort has no parent. */
export function renderParentCohortLink(parentName?: string, cluster?: string) {
  if (!parentName) {
    return renderParentNameDisplay(parentName);
  }

  return renderCohortLink(parentName, cluster);
}

/** Render a ResourceFlavor reference as a detail-page link when present. */
export function renderResourceFlavorLink(flavorName?: string, cluster?: string) {
  if (!flavorName) {
    return '-';
  }

  return (
    <Link
      routeName={kueueRouteNames.resourceFlavorDetail}
      params={{ name: flavorName }}
      activeCluster={cluster}
    >
      {flavorName}
    </Link>
  );
}

/** Render a WorkloadPriorityClass reference as a detail-page link when present. */
export function renderWorkloadPriorityClassLink(priorityClassName?: string, cluster?: string) {
  if (!priorityClassName) {
    return '-';
  }

  return (
    <Link
      routeName={kueueRouteNames.workloadPriorityClassDetail}
      params={{ name: priorityClassName }}
      activeCluster={cluster}
    >
      {priorityClassName}
    </Link>
  );
}

/** Render a ClusterQueue reference as a detail-page link when present. */
export function renderClusterQueueLink(clusterQueueName?: string, cluster?: string) {
  if (!clusterQueueName) {
    return '-';
  }

  return (
    <Link
      routeName={kueueRouteNames.clusterQueueDetail}
      params={{ name: clusterQueueName }}
      activeCluster={cluster}
    >
      {clusterQueueName}
    </Link>
  );
}

/** Render a LocalQueue reference as a detail-page link when present. */
export function renderLocalQueueLink(queueName?: string, namespace?: string, cluster?: string) {
  if (!queueName || !namespace) {
    return '-';
  }

  return (
    <Link
      routeName={kueueRouteNames.localQueueDetail}
      params={{ namespace, name: queueName }}
      activeCluster={cluster}
    >
      {queueName}
    </Link>
  );
}

/**
 * Render owner references as links to Headlamp's detail pages in the given namespace.
 * Kinds Headlamp has no page for stay as Kind/name text.
 */
export function renderOwnerReferenceLinks(
  ownerReferences: KubeOwnerReference[] = [],
  namespace?: string,
  cluster?: string
) {
  if (ownerReferences.length === 0) {
    return '-';
  }

  return ownerReferences.map((reference, index) => {
    const resourceClass = K8s.ResourceClasses[reference.kind as keyof typeof K8s.ResourceClasses];
    const label = `${reference.kind}/${reference.name}`;
    const linkable =
      namespace &&
      resourceClass?.isNamespaced &&
      [resourceClass.apiVersion].flat().includes(reference.apiVersion);
    // Build the owner as a KubeObject so Link resolves its URL through getDetailsLink(),
    // which also works for plugin classes whose detailsRoute is a path template.
    const ResourceType = resourceClass as unknown as new (
      jsonData: KubeObjectInterface,
      cluster?: string
    ) => KubeObject;
    const owner = linkable
      ? new ResourceType(
          {
            apiVersion: reference.apiVersion,
            kind: reference.kind,
            metadata: { name: reference.name, namespace, uid: reference.uid },
          } as KubeObjectInterface,
          cluster
        )
      : undefined;

    return (
      <Fragment key={reference.uid || label}>
        {index > 0 && ', '}
        {owner ? <Link kubeObject={owner}>{label}</Link> : label}
      </Fragment>
    );
  });
}
