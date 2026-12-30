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
import ResourceFlavorList from './List';

const meta = {
  title: 'Kueue/ResourceFlavors/List',
  component: ResourceFlavorList,
  decorators: [withHeadlamp],
  parameters: kueueParameters(),
} satisfies Meta<typeof ResourceFlavorList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Populated: Story = {
  play: shows('default-flavor', 'spot-flavor', 'kubernetes.io/os=linux'),
};

export const Empty: Story = {
  parameters: kueueParameters('empty'),
  play: shows('No data to be shown.'),
};

export const AccessDenied: Story = {
  parameters: kueueParameters('denied'),
  play: shows(/not authorized to list this page/),
};
