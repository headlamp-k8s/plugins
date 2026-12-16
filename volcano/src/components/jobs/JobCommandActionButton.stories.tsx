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

import pauseIcon from '@iconify/icons-mdi/pause';
import playCircleIcon from '@iconify/icons-mdi/play-circle';
import type { Meta, StoryFn } from '@storybook/react';
import { SnackbarProvider } from 'notistack';
import { MemoryRouter } from 'react-router-dom';
import type { VolcanoJob } from '../../resources/job';
import JobCommandActionButton from './JobCommandActionButton';

const baseJob = {
  metadata: {
    name: 'example-job',
    namespace: 'default',
    uid: 'example-job-uid',
  },
  getNamespace() {
    return 'default';
  },
} as unknown as VolcanoJob;

const meta = {
  title: 'Jobs/JobCommandActionButton',
  component: JobCommandActionButton,
  decorators: [
    Story => (
      <SnackbarProvider>
        <MemoryRouter>
          <div
            style={{
              minHeight: 120,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
            }}
          >
            <Story />
          </div>
        </MemoryRouter>
      </SnackbarProvider>
    ),
  ],
} satisfies Meta<typeof JobCommandActionButton>;

export default meta;

const Template: StoryFn<typeof JobCommandActionButton> = args => (
  <JobCommandActionButton {...args} />
);

export const Suspend = Template.bind({});
Suspend.args = {
  job: baseJob,
  label: 'Suspend',
  icon: pauseIcon,
  action: 'AbortJob',
  successMessage: 'Suspend command created for example-job',
  longDescription: 'Suspend this job (vcctl job suspend).',
};

export const Resume = Template.bind({});
Resume.args = {
  job: baseJob,
  label: 'Resume',
  icon: playCircleIcon,
  action: 'ResumeJob',
  successMessage: 'Resume command created for example-job',
  longDescription: 'Resume this job (vcctl job resume).',
};
