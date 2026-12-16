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
import { useParams } from 'react-router-dom';
import { VeleroBackupRepository } from '../../resources/storage';
import { getStorageStatusColor } from '../../utils/status';
import { VeleroInstallCheck } from '../common/VeleroInstallCheck';

function BackupRepositoryDetailContent() {
  const { namespace, name } = useParams<{ namespace: string; name: string }>();

  return (
    <DetailsGrid
      resourceType={VeleroBackupRepository}
      name={name}
      namespace={namespace}
      withEvents
      noDefaultActions
      extraInfo={item => {
        if (!item) {
          return [];
        }
        return [
          {
            name: 'Status',
            value: (
              <StatusLabel status={getStorageStatusColor(item.phase)}>{item.phase}</StatusLabel>
            ),
          },
          { name: 'Repository type', value: item.repositoryType },
          { name: 'Volume namespace', value: item.volumeNamespace },
          { name: 'Storage location', value: item.backupStorageLocation },
          { name: 'Message', value: item.statusMessage || 'N/A' },
        ];
      }}
    />
  );
}

/** Phase 3: BackupRepository detail. */
export default function BackupRepositoryDetail() {
  return (
    <VeleroInstallCheck>
      <BackupRepositoryDetailContent />
    </VeleroInstallCheck>
  );
}
