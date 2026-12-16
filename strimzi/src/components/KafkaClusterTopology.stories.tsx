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

/**
 * KafkaClusterTopology uses React Flow, ApiProxy, and large Strimzi graph logic.
 * Importing it in Storybook previously triggered headlamp KubeObject init issues.
 */
import React from 'react';
import { Alert, Box, Typography } from '@mui/material';
import { Meta, StoryObj } from '@storybook/react';

function TopologyNote() {
  return (
    <Box sx={{ p: 2, maxWidth: 640 }}>
      <Alert severity="info" sx={{ mb: 2 }}>
        The interactive topology graph is rendered by <strong>KafkaClusterTopology</strong> inside{' '}
        <strong>KafkaTopologyModal</strong> in the real app.
      </Alert>
      <Typography variant="body2" color="text.secondary" paragraph>
        Open <strong>Strimzi → Kafka Clusters</strong> in Headlamp and click <strong>View</strong> in the Topology
        column to see pods, StrimziPodSets, and zoom controls (React Flow).
      </Typography>
      <Typography variant="body2" color="text.secondary">
        For a modal shell-only preview in Storybook, see <code>strimzi/KafkaTopologyModal</code>.
      </Typography>
    </Box>
  );
}

const meta: Meta = {
  title: 'strimzi/KafkaClusterTopology',
  parameters: {
    docs: {
      description: {
        component: 'Topology graph is not bundled in Storybook; use Headlamp with a cluster.',
      },
    },
  },
};
export default meta;

type Story = StoryObj;

export const Documentation: Story = {
  render: () => <TopologyNote />,
};
