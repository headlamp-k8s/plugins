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
 * ResourceEditor loads/saves JSON via ApiProxy and Monaco — not suitable for Storybook without heavy MSW.
 * This story documents the component; use Headlamp + cluster to exercise it.
 */
import React from 'react';
import { Alert, Box, Typography } from '@mui/material';
import { Meta, StoryObj } from '@storybook/react';

function ResourceEditorNote() {
  return (
    <Box sx={{ p: 2, maxWidth: 560 }}>
      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>ResourceEditor</strong> opens from the topology view when editing a Strimzi resource. It uses{' '}
        <code>ApiProxy</code> and <code>@monaco-editor/react</code>.
      </Alert>
      <Typography variant="body2" color="text.secondary">
        Run the plugin in Headlamp, open a Kafka cluster topology, and use edit actions to see this component.
      </Typography>
    </Box>
  );
}

const meta: Meta = {
  title: 'strimzi/ResourceEditor',
  parameters: {
    docs: {
      description: {
        component: 'No live preview in Storybook; requires backend and Monaco bundle.',
      },
    },
  },
};
export default meta;

type Story = StoryObj;

export const Documentation: Story = {
  render: () => <ResourceEditorNote />,
};
