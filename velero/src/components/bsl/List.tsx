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

import { Link, ResourceListView, StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { getVeleroNamespaceListOptions, useVeleroNamespaceRequests } from '../../config';
import { VeleroBackupStorageLocation } from '../../resources/storage';
import { getStorageStatusColor } from '../../utils/status';
import { veleroListFilterFunction } from '../../utils/veleroListFilter';
import { veleroRouteNames } from '../../utils/veleroRoutes';
import { VeleroInstallCheck } from '../common/VeleroInstallCheck';

function BslListContent() {
  const namespaceRequests = useVeleroNamespaceRequests();
  const [locations, error] = VeleroBackupStorageLocation.useList(
    getVeleroNamespaceListOptions(namespaceRequests)
  );

  return (
    <ResourceListView
      title="Backup Storage Locations"
      data={locations}
      errorMessage={error?.message}
      enableRowActions={false}
      enableRowSelection={false}
      filterFunction={veleroListFilterFunction}
      headerProps={{
        noNamespaceFilter: true,
        titleSideActions: [],
      }}
      columns={[
        'name',
        'namespace',
        {
          id: 'provider',
          label: 'Provider',
          getValue: (item: VeleroBackupStorageLocation) => item.provider,
        },
        {
          id: 'bucket',
          label: 'Bucket',
          getValue: (item: VeleroBackupStorageLocation) => item.bucket,
          render: (item: VeleroBackupStorageLocation) => (
            <Link
              routeName={veleroRouteNames.bslDetail}
              params={{ namespace: item.getNamespace(), name: item.getName() }}
              activeCluster={item.cluster}
            >
              {item.bucket}
            </Link>
          ),
        },
        {
          id: 'accessMode',
          label: 'Access mode',
          getValue: (item: VeleroBackupStorageLocation) => item.accessMode,
        },
        {
          id: 'phase',
          label: 'Status',
          getValue: (item: VeleroBackupStorageLocation) => item.phase,
          render: (item: VeleroBackupStorageLocation) => (
            <StatusLabel status={getStorageStatusColor(item.phase)}>{item.phase}</StatusLabel>
          ),
        },
        'age',
      ]}
    />
  );
}

/** Phase 3: BSL list (where backups are stored). */
export default function BslList() {
  return (
    <VeleroInstallCheck>
      <BslListContent />
    </VeleroInstallCheck>
  );
}
