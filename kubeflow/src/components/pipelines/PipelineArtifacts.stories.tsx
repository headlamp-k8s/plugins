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
import { TestProvider } from '../common/TestProvider';
import { PipelineArtifacts } from './PipelineArtifacts';

const meta: Meta<typeof PipelineArtifacts> = {
  title: 'Kubeflow/Pipelines/PipelineArtifacts',
  component: PipelineArtifacts,
  decorators: [
    Story => (
      <TestProvider>
        <Story />
      </TestProvider>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component: 'Discovered pipeline roots from recent runs.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof PipelineArtifacts>;

export const Default: Story = {};
