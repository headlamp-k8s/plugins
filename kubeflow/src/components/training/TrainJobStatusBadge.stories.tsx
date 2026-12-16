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
import React from 'react';
import { TrainJobClass } from '../../resources/trainJob';
import { TestProvider } from '../common/TestProvider';
import { allTrainJobs } from './__fixtures__/mockData';
import { TrainJobStatusBadge } from './TrainJobStatusBadge';

const meta: Meta<typeof TrainJobStatusBadge> = {
  title: 'Kubeflow/Training/TrainJobStatusBadge',
  component: TrainJobStatusBadge,
  decorators: [
    Story => (
      <TestProvider>
        <Story />
      </TestProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof TrainJobStatusBadge>;

const jobs = allTrainJobs.map(job => new TrainJobClass(job));

export const Running: Story = {
  args: { job: jobs[0] },
};

export const Suspended: Story = {
  args: { job: jobs[1] },
};

export const Failed: Story = {
  args: { job: jobs[2] },
};

export const Succeeded: Story = {
  args: { job: jobs[3] },
};
