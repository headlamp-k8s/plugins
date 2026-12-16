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
import { PipelineClass } from '../../resources/pipeline';
import { PipelineRunClass } from '../../resources/pipelineRun';
import { PipelineVersionClass } from '../../resources/pipelineVersion';
import { TestProvider } from '../common/TestProvider';
import { allPipelines, allRuns, allVersions } from './__fixtures__/mockData';
import { PipelinesOverviewContent } from './PipelinesOverviewCards';

const meta: Meta<typeof PipelinesOverviewContent> = {
  title: 'Kubeflow/Pipelines/Overview',
  component: PipelinesOverviewContent,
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
        component:
          'Presentational dashboard for Kubeflow Pipelines, showing summary cards, control plane info, and recent resource tables.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof PipelinesOverviewContent>;

/** Full dashboard with sample pipelines, runs, and versions. */
export const Default: Story = {
  args: {
    summaryCards: [
      { title: 'Pipelines', value: 1, icon: 'mdi:sitemap', subtitle: '1 ready, 0 failed' },
      {
        title: 'Pipeline Versions',
        value: 1,
        icon: 'mdi:source-branch',
        subtitle: '1 total versions discovered',
      },
      {
        title: 'Runs',
        value: 1,
        icon: 'mdi:play-circle-outline',
        subtitle: '0 running, 1 succeeded, 0 failed',
      },
      { title: 'Recurring Runs', value: 1, icon: 'mdi:calendar-refresh', subtitle: '1 enabled' },
      { title: 'Experiments', value: 1, icon: 'mdi:flask-outline', subtitle: '1 experiment' },
      {
        title: 'Namespaces',
        value: 1,
        icon: 'mdi:folder-multiple',
        subtitle: 'KFP data across namespaces',
      },
    ],
    controlPlaneRows: [
      { label: 'Cluster', value: 'storybook-cluster' },
      { label: 'Detected Namespaces', value: 'default' },
      { label: 'Native API Mode', value: 'Yes' },
      { label: 'API Service', value: 'ml-pipeline.kubeflow' },
      { label: 'API Endpoint', value: 'ml-pipeline.kubeflow:8888' },
      { label: 'Versions / Pipeline', value: '1.0' },
    ],
    accessRows: [
      { resource: 'Pipelines', access: 'Allowed' },
      { resource: 'Pipeline Versions', access: 'Allowed' },
      { resource: 'Runs', access: 'Allowed' },
      { resource: 'Recurring Runs', access: 'Allowed' },
      { resource: 'Experiments', access: 'Allowed' },
    ],
    kfpDeployments: [
      {
        metadata: { name: 'ml-pipeline', namespace: 'kubeflow' },
        status: { readyReplicas: 1, availableReplicas: 1 },
        spec: { replicas: 1 },
        getAge: () => '10d',
      },
    ],
    failureRows: [],
    recentPipelines: allPipelines.map(p => new PipelineClass(p as any)),
    recentVersions: allVersions.map(v => new PipelineVersionClass(v as any)),
    recentRuns: allRuns.map(r => new PipelineRunClass(r as any)),
    versionList: allVersions.map(v => new PipelineVersionClass(v as any)),
    hasListErrors: false,
  },
};

/** Dashboard showing a failure in the recent activities. */
export const WithFailures: Story = {
  args: {
    ...Default.args,
    failureRows: [
      {
        kind: 'Run',
        name: 'failed-run',
        namespace: 'default',
        status: 'Error',
        link: 'failed-run',
        createdAt: '2025-01-01T15:00:00Z',
      },
    ],
  },
};

/** Empty dashboard state. */
export const Empty: Story = {
  args: {
    summaryCards: Default.args?.summaryCards?.map(c => ({ ...c, value: 0, subtitle: 'None' })),
    controlPlaneRows: Default.args?.controlPlaneRows,
    accessRows: Default.args?.accessRows,
    kfpDeployments: [],
    failureRows: [],
    recentPipelines: [],
    recentVersions: [],
    recentRuns: [],
    versionList: [],
    hasListErrors: false,
  },
};
