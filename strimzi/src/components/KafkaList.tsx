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
import { Button } from '@mui/material';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka } from '../resources/kafka';
import { KafkaTopologyModal } from './KafkaTopologyModal';
import type { KafkaInterface } from '../resources/kafka';
import { useStrimziApiVersions } from '../hooks/useStrimziApiVersions';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';

export function KafkaList() {
  const { ready, installed } = useStrimziApiVersions();
  const [selectedKafka, setSelectedKafka] = React.useState<KafkaInterface | null>(null);
  const [isTopologyModalOpen, setIsTopologyModalOpen] = React.useState(false);

  // Keep this after the hooks, so the same hooks run before and after the API check finishes.
  if (ready && !installed) return <StrimziNotInstalledMessage />;

  const columns: (ColumnType | ResourceTableColumn<Kafka>)[] = [
    'name',
    'namespace',
    {
      id: 'mode',
      label: 'Mode',
      getValue: (item: Kafka) => item.clusterMode,
    },
    {
      id: 'version',
      label: 'Version',
      getValue: (item: Kafka) => item.kafkaVersion,
    },
    {
      id: 'replicas',
      label: 'Replicas',
      getValue: (item: Kafka) => item.replicasDisplay,
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: Kafka) => String(item.readyStatus ?? 'Unknown'),
    },
    {
      id: 'topology',
      label: 'Topology',
      getValue: () => '',
      render: (item: Kafka) => (
        <Button
          size="small"
          variant="outlined"
          onClick={() => {
            setSelectedKafka(item.jsonData);
            setIsTopologyModalOpen(true);
          }}
        >
          View
        </Button>
      ),
    },
    'age',
  ];

  return (
    <>
      <ResourceListView
        title="Kafka Clusters"
        resourceClass={Kafka}
        columns={columns}
      />
      <KafkaTopologyModal
        kafka={selectedKafka}
        open={isTopologyModalOpen}
        onClose={() => {
          setIsTopologyModalOpen(false);
          setSelectedKafka(null);
        }}
      />
    </>
  );
}
