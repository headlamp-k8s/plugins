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

import { DetailsGrid, StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { VeleroVolumeSnapshotLocation } from '../../resources/storage';
import { getStorageStatusColor } from '../../utils/status';
import { VeleroInstallCheck } from '../common/VeleroInstallCheck';

function VslDetailContent() {
  const { namespace, name } = useParams<{ namespace: string; name: string }>();

  return (
    <DetailsGrid
      resourceType={VeleroVolumeSnapshotLocation}
      name={name}
      namespace={namespace}
      withEvents
      noDefaultActions
      extraInfo={item => {
        if (!item) {
          return [];
        }
        const rows: { name: string; value: ReactNode }[] = [
          { name: 'Provider', value: item.provider },
          { name: 'Config', value: item.configDisplay },
        ];
        // Only show Status when Velero actually reported a phase.
        if (item.hasReportedPhase) {
          rows.unshift({
            name: 'Status',
            value: (
              <StatusLabel status={getStorageStatusColor(item.phase)}>{item.phase}</StatusLabel>
            ),
          });
        }
        return rows;
      }}
    />
  );
}

/** Phase 3: VSL detail. */
export default function VslDetail() {
  return (
    <VeleroInstallCheck>
      <VslDetailContent />
    </VeleroInstallCheck>
  );
}
