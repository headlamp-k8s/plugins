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
import { Link, SectionBox, SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Kafka } from '../../resources/kafka';
import { KafkaNodePool } from '../../resources/kafkaNodePool';
import { NodePoolRoles } from './NodePoolRoles';

/** The node pools of a Kafka cluster, found by the `strimzi.io/cluster` label. */
export function KafkaNodePoolsSection(props: { kafka: Kafka }) {
  const { kafka } = props;
  const { items, error } = KafkaNodePool.useList({
    namespace: kafka.getNamespace(),
    cluster: kafka.cluster,
    labelSelector: `strimzi.io/cluster=${kafka.getName()}`,
  });

  return (
    <SectionBox title="Node pools">
      <SimpleTable
        columns={[
          {
            label: 'Name',
            getter: (pool: KafkaNodePool) => (
              <Link
                routeName="Kafka Node Pool"
                params={{ namespace: pool.getNamespace(), name: pool.getName() }}
                activeCluster={pool.cluster}
              >
                {pool.getName()}
              </Link>
            ),
          },
          { label: 'Roles', getter: (pool: KafkaNodePool) => <NodePoolRoles roles={pool.roles} /> },
          { label: 'Desired replicas', getter: (pool: KafkaNodePool) => pool.desiredReplicas },
          { label: 'Node IDs', getter: (pool: KafkaNodePool) => pool.nodeIdsDisplay },
          { label: 'Storage', getter: (pool: KafkaNodePool) => pool.storageDisplay },
        ]}
        data={items}
        errorMessage={error ? String(error) : null}
        emptyMessage="No node pools found for this cluster."
      />
    </SectionBox>
  );
}
