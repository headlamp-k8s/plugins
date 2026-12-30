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
import { setStorybookResourceFlavors } from '../common/StorybookMocks';
import { TestProvider } from '../common/TestProvider';
import { allResourceFlavors } from './__fixtures__/mockData';
import ResourceFlavorDetail from './Detail';

const meta: Meta<typeof ResourceFlavorDetail> = {
  title: 'Kueue/ResourceFlavors/Detail',
  component: ResourceFlavorDetail,
  decorators: [
    Story => {
      setStorybookResourceFlavors(allResourceFlavors);
      return (
        <TestProvider>
          <Story />
        </TestProvider>
      );
    },
  ],
  parameters: {
    docs: {
      description: {
        component:
          'The ResourceFlavor detail page rendered with the fixtures from kueue/test-files/deploy. The related ClusterQueues section is backed by the team-a ClusterQueue fixture, which uses default-flavor and spot-flavor.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof ResourceFlavorDetail>;

export const DefaultFlavor: Story = {
  args: { name: 'default-flavor' },
};

export const SpotFlavor: Story = {
  args: { name: 'spot-flavor' },
};

/** No ClusterQueue uses this flavor, so the related section shows its empty state. */
export const TopologyAwareFlavor: Story = {
  args: { name: 'topology-aware-flavor' },
};
