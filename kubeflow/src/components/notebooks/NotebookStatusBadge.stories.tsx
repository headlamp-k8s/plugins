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
import { NotebookStatusBadge } from '../common/NotebookStatusBadge';
import {
  notebookFailed,
  notebookPending,
  notebookRunning,
  notebookTerminated,
} from './__fixtures__/mockData';

const meta: Meta<typeof NotebookStatusBadge> = {
  title: 'Kubeflow/Badges/NotebookStatusBadge',
  component: NotebookStatusBadge,
  parameters: {
    docs: {
      description: {
        component:
          'Visual status badge derived from a Notebook jsonData object. Shows label, icon, and tooltip reason for error states.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof NotebookStatusBadge>;

export const Running: Story = {
  args: { jsonData: notebookRunning },
};

export const Pending: Story = {
  args: { jsonData: notebookPending },
};

export const Failed: Story = {
  args: { jsonData: notebookFailed },
};

export const Terminated: Story = {
  args: { jsonData: notebookTerminated },
};

export const NoStatus: Story = {
  args: { jsonData: {} },
};
