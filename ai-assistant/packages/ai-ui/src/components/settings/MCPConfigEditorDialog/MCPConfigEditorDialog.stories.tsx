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

import type { Meta, StoryObj } from '@storybook/react';
import MCPConfigEditorDialog, {
  type MCPConfig,
  type MCPConfigEditorDialogProps,
} from './MCPConfigEditorDialog';

const meta = {
  title: 'AI UI/Settings/MCPConfigEditorDialog',
  component: MCPConfigEditorDialog,
} satisfies Meta<typeof MCPConfigEditorDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const sampleMCPConfig: MCPConfig = {
  enabled: true,
  servers: [
    {
      name: 'cluster-tools',
      command: 'npx',
      args: ['cluster-tools-mcp', '--stdio'],
      env: { LOG_LEVEL: 'info' },
      enabled: true,
      autoApprove: false,
    },
  ],
};

export const openMCPConfigEditorArgs: MCPConfigEditorDialogProps = {
  open: true,
  onClose: () => undefined,
  config: sampleMCPConfig,
  onSave: () => undefined,
};
export const Open: Story = { args: openMCPConfigEditorArgs };

export const closedMCPConfigEditorArgs: MCPConfigEditorDialogProps = {
  ...openMCPConfigEditorArgs,
  open: false,
};
export const Closed: Story = { args: closedMCPConfigEditorArgs };
