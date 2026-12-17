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
import { Link, Loader, ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { MachineHealthCheck } from '../../resources/machinehealthcheck';
import { useCapiApiVersion } from '../../utils/capiVersion';

interface MachineHealthChecksListWithDataProps {
  MachineHealthCheckClass: typeof MachineHealthCheck;
}

/**
 * Data-fetching wrapper for the machine health check list.
 *
 * @param props - Component properties.
 * @param props.MachineHealthCheckClass - The MachineHealthCheck resource class bound to a specific API version.
 */
function MachineHealthChecksListWithData({
  MachineHealthCheckClass,
}: MachineHealthChecksListWithDataProps) {
  const { t } = useTranslation();
  return (
    <ResourceListView
      title={t('Machine Health Checks')}
      resourceClass={MachineHealthCheckClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'cluster',
          label: t('Cluster'),
          getValue: mhc => mhc.metadata?.labels?.['cluster.x-k8s.io/cluster-name'],
          render: mhc => (
            <Link
              routeName="capicluster"
              params={{
                name: mhc.metadata?.labels?.['cluster.x-k8s.io/cluster-name'],
                namespace: mhc.metadata?.namespace,
              }}
            >
              {mhc.metadata?.labels?.['cluster.x-k8s.io/cluster-name']}
            </Link>
          ),
        },
        {
          id: 'expectedMachines',
          label: t('Expected Machines'),
          getValue: mhc => mhc.status?.expectedMachines,
        },
        {
          id: 'maxUnhealthy',
          label: t('Max Unhealthy'),
          getValue: mhc => mhc.spec?.maxUnhealthy,
        },
        {
          id: 'currentHealthy',
          label: t('Current Healthy'),
          getValue: mhc => mhc.status?.currentHealthy,
        },
        'age',
      ]}
    />
  );
}

/**
 * Main entry point for the MachineHealthChecks list view.
 * Detects the CAPI version and renders the list with the correct resource class.
 */
export function MachineHealthChecksList() {
  const { t } = useTranslation();
  const version = useCapiApiVersion(MachineHealthCheck.crdName, 'v1beta1');
  const VersionedMachineHealthCheck = useMemo(
    () => (version ? MachineHealthCheck.withApiVersion(version) : MachineHealthCheck),
    [version]
  );
  if (!version) return <Loader title={t('Detecting MachineHealthCheck version')} />;
  return <MachineHealthChecksListWithData MachineHealthCheckClass={VersionedMachineHealthCheck} />;
}
