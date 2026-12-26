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
import { Box, Chip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  DateLabel,
  SectionHeader,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Meta, StoryObj } from '@storybook/react';
import type { KafkaBridgeInterface } from '../resources/kafkaBridge';
import { mockKafkaBridges } from '../storybookMocks/strimziMocks';
import { bridgeReplicasText } from '../utils/bridge';
import { readyChipProps } from '../utils/readyChip';

interface PureKafkaBridgeListProps {
  items: KafkaBridgeInterface[];
}

/**
 * Storybook-only version of KafkaBridgeList. Same columns and chip,
 * without calling the Kubernetes API.
 */
export function PureKafkaBridgeList({ items }: PureKafkaBridgeListProps) {
  const theme = useTheme();

  const statusChip = (b: KafkaBridgeInterface) => {
    const { label, color } = readyChipProps(
      b.status?.conditions?.find(c => c.type === 'Ready')?.status
    );
    return (
      <Chip
        label={label}
        variant={theme.palette.mode === 'dark' ? 'outlined' : 'filled'}
        size="medium"
        color={color}
        sx={{ borderRadius: '4px' }}
      />
    );
  };

  return (
    <Box>
      <SectionHeader title="Kafka Bridges" />
      <SimpleTable
        columns={[
          { label: 'Name', getter: row => row.metadata.name },
          { label: 'Namespace', getter: row => row.metadata.namespace },
          {
            label: 'Replicas',
            getter: row => bridgeReplicasText(row.spec?.replicas, row.status?.replicas),
          },
          { label: 'Bootstrap servers', getter: row => row.spec?.bootstrapServers ?? '-' },
          { label: 'HTTP URL', getter: row => row.status?.url ?? '-' },
          { label: 'Status', getter: statusChip },
          {
            label: 'Age',
            getter: row => <DateLabel date={row.metadata.creationTimestamp} format="mini" />,
          },
        ]}
        data={items}
        emptyMessage="No Kafka Bridges found"
      />
    </Box>
  );
}

const meta: Meta<typeof PureKafkaBridgeList> = {
  title: 'strimzi/KafkaBridgeList',
  component: PureKafkaBridgeList,
};
export default meta;

type Story = StoryObj<typeof PureKafkaBridgeList>;

export const Default: Story = {
  args: { items: mockKafkaBridges },
};

export const Empty: Story = {
  args: { items: [] },
};
