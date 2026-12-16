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

const meta: Meta<typeof ProfileStatusBadge> = {
  title: 'Kubeflow/Badges/ProfileStatusBadge',
  component: ProfileStatusBadge,
  parameters: {
    docs: {
      description: {
        component:
          'Visual status badge derived from a Profile jsonData object. Shows Ready / Not Ready / Active states.',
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

export const NoData: Story = {
  args: { jsonData: {} },
};
