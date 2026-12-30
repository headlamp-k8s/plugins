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
import { MachineDeployment } from '../../resources/machinedeployment';
import { useCapiApiVersion } from '../../utils/capiVersion';
import { getPhaseStatus, renderConditionStatus } from '../common/util';

interface MachineDeploymentsListWithDataProps {
  MachineDeploymentClass: typeof MachineDeployment;
}

/**
 * Renders the machine deployment list view using the provided class (versioned).
 *
 * @param props - Component properties.
 * @param props.MachineDeploymentClass - The MachineDeployment resource class to use.
 */
/**
 * Data-fetching wrapper for the machine deployment list.
 *
 * @param props - Component properties.
 * @param props.MachineDeploymentClass - The MachineDeployment resource class bound to a specific API version.
 */
function MachineDeploymentsListWithData({
  MachineDeploymentClass,
}: MachineDeploymentsListWithDataProps) {
  const { t } = useTranslation();
  return (
    <ResourceListView
      title={t('Machine Deployments')}
      resourceClass={MachineDeploymentClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'cluster',
          label: t('Cluster'),
          getValue: deployment =>
            deployment.metadata?.labels?.['cluster.x-k8s.io/cluster-name'] ?? '-',
          render: deployment => {
            const cluster = deployment.metadata?.labels?.['cluster.x-k8s.io/cluster-name'];
            if (!cluster) return '-';
            return (
              <Link
                routeName="capicluster"
                params={{
                  name: cluster,
                  namespace: deployment.metadata?.namespace ?? '',
                }}
              >
                {cluster}
              </Link>
            );
          },
        },
        {
          id: 'ready',
          label: t('Ready'),
          getValue: deployment =>
            `${deployment.status?.readyReplicas ?? 0}/${deployment.spec?.replicas ?? 0}`,
          render: deployment => {
            const ready = deployment.status?.readyReplicas ?? 0;
            const desired = deployment.spec?.replicas ?? 0;
            const isReady = ready === desired && desired > 0;
            return (
              <StatusLabel status={isReady ? 'success' : 'warning'}>
                {ready}/{desired}
              </StatusLabel>
            );
          },
        },
        {
          id: 'available',
          label: t('Available'),
          getValue: deployment => deployment.status?.availableReplicas ?? 0,
        },
        {
          id: 'uptodate',
          label: t('Up-to-date'),
          getValue: deployment => deployment.upToDateReplicas ?? '-',
        },
        {
          id: 'phase',
          label: t('Phase'),
          getValue: deployment => deployment.status?.phase,
          render: deployment => {
            const phase = deployment.status?.phase;
            if (!phase) return '-';
            return <StatusLabel status={getPhaseStatus(phase)}>{phase}</StatusLabel>;
          },
        },
        {
          id: 'paused',
          label: t('Paused'),
          getValue: deployment => (deployment.spec?.paused ? 'true' : 'false'),
          render: deployment =>
            renderConditionStatus(deployment.spec?.paused ? 'true' : 'false', undefined, {
              trueLabel: t('true'),
              falseLabel: t('false'),
              trueStatus: 'warning',
              falseStatus: 'success',
            }),
        },
        {
          id: 'version',
          label: t('Version'),
          getValue: deployment => deployment.spec?.template?.spec?.version ?? '-',
        },
        'age',
      ]}
    />
  );
}

/**
 * Main entry point for the MachineDeployment list view.
 * Handles API version detection and passes the versioned class to the renderer.
 */
export function MachineDeploymentsList() {
  const { t } = useTranslation();
  const version = useCapiApiVersion(MachineDeployment.crdName, 'v1beta1');
  const VersionedMachineDeployment = useMemo(
    () => (version ? MachineDeployment.withApiVersion(version) : MachineDeployment),
    [version]
  );
  if (!version) return <Loader title={t('Detecting Cluster API version')} />;

  return <MachineDeploymentsListWithData MachineDeploymentClass={VersionedMachineDeployment} />;
}
