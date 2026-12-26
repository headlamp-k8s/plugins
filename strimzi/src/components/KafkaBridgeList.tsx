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

import React from 'react';
import { Chip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaBridge } from '../resources/kafkaBridge';
import { bridgeReplicasText } from '../utils/bridge';
import { readyChipProps } from '../utils/readyChip';
import { useStrimziApiVersions } from '../hooks/useStrimziApiVersions';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';

export function KafkaBridgeList() {
  const theme = useTheme();
  const { ready, installed } = useStrimziApiVersions();

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  const columns: (ColumnType | ResourceTableColumn<KafkaBridge>)[] = [
    'name',
    'namespace',
    {
      id: 'replicas',
      label: 'Replicas',
      getValue: (item: KafkaBridge) =>
        bridgeReplicasText(item.desiredReplicas, item.currentReplicas),
    },
    {
      id: 'bootstrap',
      label: 'Bootstrap servers',
      getValue: (item: KafkaBridge) => item.bootstrapServers,
    },
    {
      id: 'url',
      label: 'HTTP URL',
      getValue: (item: KafkaBridge) => item.bridgeUrl ?? '-',
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: KafkaBridge) => String(item.readyStatus ?? 'Unknown'),
      render: (item: KafkaBridge) => {
        const { label, color } = readyChipProps(item.readyStatus);
        return (
          <Chip
            label={label}
            variant={theme.palette.mode === 'dark' ? 'outlined' : 'filled'}
            size="medium"
            color={color}
            sx={{ borderRadius: '4px' }}
          />
        );
      },
    },
    'age',
  ];

  return <ResourceListView title="Kafka Bridges" resourceClass={KafkaBridge} columns={columns} />;
}
