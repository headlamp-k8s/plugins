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
import {
  Link,
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaNodePool } from '../resources/kafkaNodePool';
import { useStrimziApiVersions } from '../hooks/useStrimziApiVersions';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { NodePoolRoles } from './nodepools/NodePoolRoles';

/**
 * List view for Strimzi `KafkaNodePool` resources. The columns follow
 * `kubectl get kafkanodepools`: desired replicas, roles and node IDs.
 */
export function KafkaNodePoolList() {
  const { ready, installed } = useStrimziApiVersions();

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  const columns: (ColumnType | ResourceTableColumn<KafkaNodePool>)[] = [
    'name',
    'namespace',
    {
      id: 'kafka',
      label: 'Kafka cluster',
      getValue: (item: KafkaNodePool) => item.kafkaClusterName || '-',
      render: (item: KafkaNodePool) =>
        item.kafkaClusterName ? (
          <Link
            routeName="Kafka Cluster"
            params={{ namespace: item.getNamespace(), name: item.kafkaClusterName }}
            activeCluster={item.cluster}
          >
            {item.kafkaClusterName}
          </Link>
        ) : (
          '-'
        ),
    },
    {
      id: 'replicas',
      label: 'Desired replicas',
      getValue: (item: KafkaNodePool) => item.desiredReplicas,
    },
    {
      id: 'roles',
      label: 'Roles',
      getValue: (item: KafkaNodePool) => item.roles.join(', '),
      render: (item: KafkaNodePool) => <NodePoolRoles roles={item.roles} />,
    },
    {
      id: 'nodeIds',
      label: 'Node IDs',
      getValue: (item: KafkaNodePool) => item.nodeIdsDisplay,
    },
    {
      id: 'storage',
      label: 'Storage',
      getValue: (item: KafkaNodePool) => item.storageDisplay,
    },
    'age',
  ];

  return (
    <ResourceListView title="Kafka Node Pools" resourceClass={KafkaNodePool} columns={columns} />
  );
}
