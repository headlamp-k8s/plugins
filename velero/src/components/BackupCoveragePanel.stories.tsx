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
import { BackupCoveragePanelPure } from './BackupCoveragePanelPure';

const meta: Meta<typeof BackupCoveragePanelPure> = {
  title: 'Velero/BackupCoveragePanel',
  component: BackupCoveragePanelPure,
  args: {
    installed: true,
    loading: false,
    coverage: [
      {
        scheduleName: 'daily-apps',
        cronSchedule: '0 7 * * *',
        nextScheduledRun: '7/6/2026, 7:00:00 AM',
        lastBackup: {
          name: 'daily-apps-20260702',
          scheduleName: 'daily-apps',
          phase: 'Completed',
          completionTimestamp: '2026-07-02T07:05:00Z',
        },
      },
    ],
  },
};

export default meta;

type Story = StoryObj<typeof BackupCoveragePanelPure>;

export const NotInstalled: Story = {
  args: {
    installed: false,
    loading: false,
    coverage: [],
  },
};

export const Loading: Story = {
  args: {
    installed: true,
    loading: true,
    coverage: [],
  },
};

export const LoadError: Story = {
  args: {
    installed: true,
    loading: false,
    error: new Error('Forbidden'),
    coverage: [],
  },
};

export const NotCovered: Story = {
  args: {
    installed: true,
    loading: false,
    coverage: [],
  },
};

export const Covered: Story = {
  args: {
    installed: true,
    loading: false,
    coverage: [
      {
        scheduleName: 'daily-apps',
        cronSchedule: '0 7 * * *',
        nextScheduledRun: '7/6/2026, 7:00:00 AM',
        lastBackup: {
          name: 'daily-apps-20260702',
          scheduleName: 'daily-apps',
          phase: 'Completed',
          completionTimestamp: '2026-07-02T07:05:00Z',
        },
      },
    ],
  },
};

export const NamespaceSummary: Story = {
  args: {
    installed: true,
    loading: false,
    sectionTitle: 'Velero schedules targeting this namespace',
    emptyMessage: 'No Velero schedule targets this namespace.',
    coverage: [
      {
        scheduleName: 'default-deployments-daily',
        cronSchedule: '0 2 * * *',
        nextScheduledRun: '7/6/2026, 2:00:00 AM',
        lastBackup: {
          name: 'default-deployments-daily-20260705',
          scheduleName: 'default-deployments-daily',
          phase: 'Completed',
          completionTimestamp: '2026-07-05T02:05:00Z',
        },
      },
    ],
  },
};
