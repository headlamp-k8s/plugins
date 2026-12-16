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

import { Box, Typography } from '@mui/material';
import type { Meta, StoryObj } from '@storybook/react';
import AIPanelComponent, { type AIPanelComponentProps } from './AIPanelComponent';

const meta: Meta<typeof AIPanelComponent> = {
  title: 'AI/Panel/AIPanelComponent',
  component: AIPanelComponent,
  parameters: { layout: 'fullscreen' },
  decorators: [
    Story => (
      <Box sx={{ display: 'flex', height: '100vh', width: '100vw' }}>
        <Box sx={{ flex: 1, p: 2 }}>
          <Typography>Main content area</Typography>
        </Box>
        <Story />
      </Box>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AIPanelComponent>;

const SampleContent = () => (
  <Box sx={{ p: 2 }}>
    <Typography variant="h6">AI Assistant</Typography>
    <Typography>Chat content goes here</Typography>
  </Box>
);

export const openPanelArgs: AIPanelComponentProps = {
  isOpen: true,
  hasValidConfig: true,
  children: <SampleContent />,
};
export const Open: Story = {
  args: openPanelArgs,
};

export const closedPanelArgs: AIPanelComponentProps = {
  ...openPanelArgs,
  isOpen: false,
  hasValidConfig: false,
};
export const Closed: Story = {
  args: closedPanelArgs,
};

export const noValidConfigArgs: AIPanelComponentProps = {
  ...openPanelArgs,
  hasValidConfig: false,
};
export const NoValidConfig: Story = {
  args: noValidConfigArgs,
};
