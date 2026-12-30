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
import ResourceFlavorDetail from './Detail';

const meta = {
  title: 'Kueue/ResourceFlavors/Detail',
  component: ResourceFlavorDetail,
  decorators: [withHeadlamp],
  parameters: kueueParameters(),
} satisfies Meta<typeof ResourceFlavorDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DefaultFlavor: Story = {
  args: { name: 'default-flavor' },
  play: shows('kubernetes.io/os=linux', 'team-a'),
};

export const Spot: Story = {
  args: { name: 'spot-flavor' },
  play: shows('cloud.provider.com/capacity-type=spot', 'team-a'),
};
