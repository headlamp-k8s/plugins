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

import { render, screen, within } from '@testing-library/react';
import type React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { OverviewContent } from './OverviewContent';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  SectionBox: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
  SimpleTable: ({ data, columns }: { data: any[]; columns: any[] }) => (
    <ul>
      {data.map((row, i) => (
        <li key={i}>
          {columns.map(column => (
            <span key={column.label}>{column.getter(row)}</span>
          ))}
        </li>
      ))}
    </ul>
  ),
}));

vi.mock('@iconify/react', () => ({ Icon: () => null }));

const spark = (name: string, state: string) => ({
  metadata: { name, namespace: 'ml' },
  status: { applicationState: { state } },
});

const trainJob = (name: string, status: object) => ({
  metadata: { name, namespace: 'ml' },
  status,
});

describe('OverviewContent', () => {
  it('lists Spark applications and TrainJobs in the workload tables', () => {
    render(
      <OverviewContent
        modules={[
          {
            title: 'Training Jobs',
            key: 'Training',
            icon: 'mdi:school',
            isInstalled: true,
            items: [
              trainJob('train-running', { jobsStatus: [{ name: 'node', ready: 1 }] }),
              trainJob('train-complete', { conditions: [{ type: 'Complete', status: 'True' }] }),
            ],
          },
          {
            title: 'Spark Applications',
            key: 'Spark',
            icon: 'mdi:flash',
            isInstalled: true,
            items: [
              spark('spark-running', 'RUNNING'),
              spark('spark-failed', 'FAILED'),
              spark('spark-submission-failed', 'SUBMISSION_FAILED'),
            ],
          },
        ]}
      />
    );

    const active = within(screen.getByRole('region', { name: 'Healthy / Active Workloads' }));
    expect(active.getByText('train-running')).toBeTruthy();
    expect(active.getByText('train-complete')).toBeTruthy();
    expect(active.getByText('spark-running')).toBeTruthy();
    expect(active.queryByText('spark-failed')).toBeNull();

    const failed = within(
      screen.getByRole('region', { name: 'Failed Workloads (Requires Attention)' })
    );
    expect(failed.getByText('spark-failed')).toBeTruthy();
    expect(failed.getByText('spark-submission-failed')).toBeTruthy();
  });
});
