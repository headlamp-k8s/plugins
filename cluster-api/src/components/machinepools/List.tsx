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
  Loader,
  ResourceListView,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { MachinePool } from '../../resources/machinepool';
import { useCapiApiVersion } from '../../utils/capiVersion';
import { getPhaseStatus } from '../common/util';

interface MachinePoolsListWithDataProps {
  MachinePoolClass: typeof MachinePool;
}

/**
 * Data-fetching wrapper for the machine pool list.
 *
 * @param props - Component properties.
 * @param props.MachinePoolClass - The machine pool resource class bound to a specific API version.
 */
function MachinePoolsListWithData({ MachinePoolClass }: MachinePoolsListWithDataProps) {
  const { t } = useTranslation();
  return (
    <ResourceListView
      title={t('Machine Pools')}
      resourceClass={MachinePoolClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'cluster',
          label: t('Cluster'),
          getValue: mp => mp.spec?.clusterName,
        },
        {
          id: 'ready',
          label: t('Ready'),
          getValue: mp => `${mp.status?.readyReplicas ?? 0}/${mp.spec?.replicas ?? 0}`,
          render: mp => {
            const ready = mp.status?.readyReplicas ?? 0;
            const desired = mp.spec?.replicas ?? 0;
            const isReady = ready === desired && desired > 0;
            return (
              <StatusLabel status={isReady ? 'success' : 'warning'}>
                {ready}/{desired}
              </StatusLabel>
            );
          },
        },
        {
          id: 'uptodate',
          label: t('Up-to-date'),
          getValue: mp => mp.upToDateReplicas ?? '-',
        },
        {
          id: 'phase',
          label: t('Phase'),
          getValue: mp => mp.status?.phase,
          render: mp => {
            const phase = mp.status?.phase;
            if (!phase) return '-';
            return <StatusLabel status={getPhaseStatus(phase)}>{phase}</StatusLabel>;
          },
        },
        {
          id: 'available',
          label: t('Available'),
          getValue: mp => mp.status?.availableReplicas ?? 0,
        },
        'age',
      ]}
    />
  );
}

/**
 * Main entry point for the MachinePools list view.
 * Detects the CAPI version and renders the list with the correct resource class.
 */
export function MachinePoolsList() {
  const { t } = useTranslation();
  const version = useCapiApiVersion(MachinePool.crdName, 'v1beta1');
  const VersionedMachinePool = useMemo(
    () => (version ? MachinePool.withApiVersion(version) : MachinePool),
    [version]
  );
  if (!version) return <Loader title={t('Detecting MachinePool version')} />;
  return <MachinePoolsListWithData MachinePoolClass={VersionedMachinePool} />;
}
