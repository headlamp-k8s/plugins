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
import { ProfileStatusBadge } from '../common/ProfileStatusBadge';
import { profileNoConditions, profileNotReady, profileReady } from './__fixtures__/mockData';

/**
 * Shows how ProfileStatusBadge renders inside a profiles list context —
 * one badge per row of the table.
 */
const meta: Meta<typeof ProfileStatusBadge> = {
  title: 'Kubeflow/Profiles/ProfileStatusBadge (List)',
  component: ProfileStatusBadge,
  parameters: {
    docs: {
      description: {
        component:
          'Profile status badges as rendered in the Profiles list view. Each story corresponds to a distinct profile state.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof ProfileStatusBadge>;

export const Ready: Story = {
  args: { jsonData: profileReady },
};

export const NotReady: Story = {
  args: { jsonData: profileNotReady },
};

export const Active: Story = {
  args: { jsonData: profileNoConditions },
};
