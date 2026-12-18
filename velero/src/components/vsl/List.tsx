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

import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { getVeleroNamespaceListOptions, useVeleroNamespaceRequests } from '../../config';
import { VeleroVolumeSnapshotLocation } from '../../resources/storage';
import { veleroListFilterFunction } from '../../utils/veleroListFilter';
import { VeleroInstallCheck } from '../common/VeleroInstallCheck';

function VslListContent() {
  const namespaceRequests = useVeleroNamespaceRequests();
  const [locations, error] = VeleroVolumeSnapshotLocation.useList(
    getVeleroNamespaceListOptions(namespaceRequests)
  );

  return (
    <ResourceListView
      title="Volume Snapshot Locations"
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
        // Use built-in name/namespace/age so column layout matches BSL and other lists.
        'name',
        'namespace',
        {
          id: 'provider',
          label: 'Provider',
          getValue: (item: VeleroVolumeSnapshotLocation) => item.provider,
        },
        // No Status: Velero usually does not set status.phase on VSL.
        'age',
      ]}
    />
  );
}

/** Phase 3: VSL list (CSI / volume snapshot config). */
export default function VslList() {
  return (
    <VeleroInstallCheck>
      <VslListContent />
    </VeleroInstallCheck>
  );
}
