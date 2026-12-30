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
import { kueueParameters, shows, withHeadlamp } from '../../storybook/kueue';
import LocalQueueDetail from './Detail';

const meta = {
  title: 'Kueue/LocalQueues/Detail',
  component: LocalQueueDetail,
  decorators: [withHeadlamp],
  parameters: kueueParameters(),
  args: { namespace: 'default' },
} satisfies Meta<typeof LocalQueueDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {
  args: { name: 'team-a-queue' },
  play: shows('team-a', 'sample-kueue-workload'),
};

export const Stopped: Story = {
  args: { name: 'team-b-queue' },
  play: shows('HoldAndDrain', 'Inactive'),
};
