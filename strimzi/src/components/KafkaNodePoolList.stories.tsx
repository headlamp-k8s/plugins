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
import { Box } from '@mui/material';
import {
  DateLabel,
  NameValueTable,
  SectionBox,
  SectionHeader,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Meta, StoryObj } from '@storybook/react';
import type { KafkaNodePoolInterface } from '../resources/kafkaNodePool';
import { mockKafkaNodePools } from '../storybookMocks/strimziMocks';
import { formatNodeIds, storageSummary, storageVolumes, volumeSize } from '../utils/nodePool';
import { NodePoolRoles } from './nodepools/NodePoolRoles';

function poolRoles(pool: KafkaNodePoolInterface): string[] {
  return pool.status?.roles ?? pool.spec?.roles ?? [];
}

/**
 * Storybook-only presentation of the KafkaNodePool list. It mirrors the
 * columns of `KafkaNodePoolList` without calling the Kubernetes API.
 */
export function PureKafkaNodePoolList({ items }: { items: KafkaNodePoolInterface[] }) {
  return (
    <Box>
      <SectionHeader title="Kafka Node Pools" />
      <SimpleTable
        columns={[
          { label: 'Name', getter: row => row.metadata.name },
          { label: 'Namespace', getter: row => row.metadata.namespace },
          {
            label: 'Kafka cluster',
            getter: row => row.metadata.labels?.['strimzi.io/cluster'] ?? '-',
          },
          { label: 'Desired replicas', getter: row => row.spec?.replicas ?? 0 },
          { label: 'Roles', getter: row => <NodePoolRoles roles={poolRoles(row)} /> },
          { label: 'Node IDs', getter: row => formatNodeIds(row.status?.nodeIds) },
          { label: 'Storage', getter: row => storageSummary(row.spec?.storage) },
          {
            label: 'Age',
            getter: row => <DateLabel date={row.metadata.creationTimestamp} format="mini" />,
          },
        ]}
        data={items}
        emptyMessage="No Kafka node pools found"
      />
    </Box>
  );
}

/** Storybook-only presentation of the KafkaNodePool detail sections. */
export function PureKafkaNodePoolDetail({ pool }: { pool: KafkaNodePoolInterface }) {
  return (
    <Box>
      <SectionBox title={pool.metadata.name}>
        <NameValueTable
          rows={[
            { name: 'Kafka cluster', value: pool.metadata.labels?.['strimzi.io/cluster'] ?? '-' },
            { name: 'Roles', value: <NodePoolRoles roles={poolRoles(pool)} /> },
            { name: 'Desired replicas', value: pool.spec?.replicas ?? 0 },
            { name: 'Current replicas', value: pool.status?.replicas ?? '-' },
            { name: 'Node IDs', value: formatNodeIds(pool.status?.nodeIds) },
          ]}
        />
      </SectionBox>
      <SectionBox title="Storage">
        <SimpleTable
          columns={[
            { label: 'ID', getter: row => row.id ?? '-' },
            { label: 'Type', getter: row => row.type },
            { label: 'Size', getter: row => volumeSize(row) ?? '-' },
            { label: 'KRaft metadata', getter: row => row.kraftMetadata ?? '-' },
          ]}
          data={storageVolumes(pool.spec?.storage)}
          emptyMessage="No storage configured."
        />
      </SectionBox>
    </Box>
  );
}

const meta: Meta<typeof PureKafkaNodePoolList> = {
  title: 'strimzi/KafkaNodePoolList',
  component: PureKafkaNodePoolList,
};
export default meta;

type Story = StoryObj<typeof PureKafkaNodePoolList>;

export const Default: Story = {
  args: { items: mockKafkaNodePools },
};

export const Empty: Story = {
  args: { items: [] },
};

export const Detail: StoryObj<typeof PureKafkaNodePoolDetail> = {
  render: () => <PureKafkaNodePoolDetail pool={mockKafkaNodePools[1]} />,
};
