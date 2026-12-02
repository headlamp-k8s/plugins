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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  Link,
  Loader,
  ResourceListView,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import {
  getKCPAvailableReplicas,
  getKCPInitialized,
  getKCPUpToDateReplicas,
  KubeadmControlPlane,
} from '../../resources/kubeadmcontrolplane';
import { useCapiApiVersion } from '../../utils/capiVersion';

interface KubeadmControlPlanesListWithDataProps {
  KubeadmControlPlaneClass: typeof KubeadmControlPlane;
}

/**
 * Data-fetching wrapper for the KubeadmControlPlane list.
 *
 * @param props - Component properties.
 * @param props.KubeadmControlPlaneClass - The KCP resource class bound to a specific API version.
 */
function KubeadmControlPlanesListWithData({
  KubeadmControlPlaneClass,
}: KubeadmControlPlanesListWithDataProps) {
  const { t } = useTranslation();
  return (
    <ResourceListView
      title={t('Kubeadm Control Planes')}
      resourceClass={KubeadmControlPlaneClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'cluster',
          label: t('Cluster'),
          getValue: kcp => kcp.metadata?.labels?.['cluster.x-k8s.io/cluster-name'] ?? '-',
          render: kcp => {
            const cluster = kcp.metadata?.labels?.['cluster.x-k8s.io/cluster-name'];
            if (!cluster) return '-';
            return (
              <Link
                routeName="capicluster"
                params={{ name: cluster, namespace: kcp.metadata?.namespace ?? '' }}
              >
                {cluster}
              </Link>
            );
          },
        },
        {
          id: 'initialized',
          label: t('Initialized'),
          // v1beta1: status.initialized / v1beta2: status.initialization.controlPlaneInitialized
          getValue: kcp => {
            const init = getKCPInitialized(kcp.jsonData);
            return init === undefined ? '-' : init ? 'True' : 'False';
          },
          render: kcp => {
            const init = getKCPInitialized(kcp.jsonData);
            if (init === undefined) return '-';
            return (
              <StatusLabel status={init ? 'success' : 'warning'}>
                {init ? t('True') : t('False')}
              </StatusLabel>
            );
          },
        },
        {
          id: 'ready',
          label: t('Ready'),
          getValue: kcp => {
            const ready = kcp.status?.readyReplicas ?? 0;
            const desired = kcp.spec?.replicas ?? 0;
            return `${ready}/${desired}`;
          },
          render: kcp => {
            const ready = kcp.status?.readyReplicas ?? 0;
            const desired = kcp.spec?.replicas ?? 0;
            const isReady = desired > 0 && ready === desired;
            return (
              <StatusLabel status={isReady ? 'success' : 'warning'}>
                {ready}/{desired}
              </StatusLabel>
            );
          },
        },
        {
          id: 'availableReplicas',
          label: t('Available'),
          getValue: kcp => {
            const val = getKCPAvailableReplicas(kcp.jsonData);
            return val !== undefined ? String(val) : '-';
          },
        },
        {
          id: 'uptodate',
          label: t('Up-to-date'),
          getValue: kcp => {
            const val = getKCPUpToDateReplicas(kcp.jsonData);
            return val !== undefined ? String(val) : '-';
          },
        },
        {
          id: 'failure',
          label: t('Failure'),
          getValue: kcp => kcp.failure?.failureReason ?? '-',
          render: kcp => {
            if (!kcp.failure) return '-';
            return (
              <StatusLabel status="error">{kcp.failure.failureReason || t('Error')}</StatusLabel>
            );
          },
        },
        {
          id: 'version',
          label: t('Version'),
          getValue: kcp => kcp.spec?.version ?? '-',
        },
        'age',
      ]}
    />
  );
}

/**
 * Main entry point for the KubeadmControlPlanes list view.
 * Detects the CAPI version and renders the list with the correct resource class.
 */
export function KubeadmControlPlanesList() {
  const { t } = useTranslation();
  const version = useCapiApiVersion(KubeadmControlPlane.crdName, 'v1beta1');
  const VersionedKubeadmControlPlane = useMemo(
    () => (version ? KubeadmControlPlane.withApiVersion(version) : KubeadmControlPlane),
    [version]
  );
  if (!version) return <Loader title={t('Detecting Cluster API version')} />;

  return (
    <KubeadmControlPlanesListWithData KubeadmControlPlaneClass={VersionedKubeadmControlPlane} />
  );
}
