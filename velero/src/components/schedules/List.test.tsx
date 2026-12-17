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

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BackupCoverageInput, scheduleBackupLookupKey } from '../../coverage';
import { formatNextScheduledRun } from '../../cron';
import { VeleroSchedule, type VeleroScheduleInterface } from '../../resources/velero';
import ScheduleList from './List';

const state = vi.hoisted(() => ({
  schedules: null as VeleroSchedule[] | null,
  schedulesError: null as Error | null,
  backupsLoading: false,
  backupsError: null as Error | null,
  latestBackupBySchedule: new Map<string, BackupCoverageInput>(),
  useScheduleList: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { post: vi.fn() },
  K8s: {
    ResourceClasses: {
      Namespace: {
        useList: () => [[], null],
      },
    },
  },
}));

vi.mock('../../resources/velero', () => {
  class MockVeleroSchedule {
    jsonData: VeleroScheduleInterface;
    cluster?: string;

    static useList = state.useScheduleList;

    constructor(json: VeleroScheduleInterface, cluster?: string) {
      this.jsonData = json;
      this.cluster = cluster;
    }

    get metadata() {
      return this.jsonData.metadata;
    }

    getName() {
      return this.jsonData.metadata.name;
    }

    getNamespace() {
      return this.jsonData.metadata.namespace ?? 'velero';
    }

    get cronSchedule() {
      return this.jsonData.spec?.schedule ?? '';
    }

    get paused() {
      return !!this.jsonData.spec?.paused;
    }

    get phase() {
      return this.jsonData.status?.phase;
    }

    get lastBackupTime() {
      return this.jsonData.status?.lastBackup;
    }

    get lastSkippedTime() {
      return this.jsonData.status?.lastSkipped;
    }

    get isFailedValidation() {
      return this.phase === 'FailedValidation';
    }

    get statusDisplay() {
      if (this.isFailedValidation) {
        return 'FailedValidation';
      }
      if (this.paused) {
        return 'Paused';
      }
      if (this.phase === 'Enabled') {
        return 'Active';
      }
      return this.phase || 'Unknown';
    }

    get isActivelyScheduling() {
      return this.phase === 'Enabled' && !this.paused && !this.isFailedValidation;
    }

    get includedNamespacesDisplay() {
      const namespaces = this.jsonData.spec?.template?.includedNamespaces;
      return !namespaces || namespaces.length === 0 ? '*' : namespaces.join(', ');
    }
  }

  return { VeleroSchedule: MockVeleroSchedule };
});

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="#backup">{children}</a>,
  StatusLabel: ({ children, status }: { children: ReactNode; status?: string }) => (
    <span data-status={status}>{children}</span>
  ),
  ResourceListView: ({
    title,
    data,
    errorMessage,
    columns,
  }: {
    title: string;
    data: VeleroSchedule[] | null;
    errorMessage?: string;
    columns: Array<
      | string
      | {
          id: string;
          label: string;
          getValue?: (item: VeleroSchedule) => unknown;
          render?: (item: VeleroSchedule) => ReactNode;
        }
    >;
  }) => {
    if (errorMessage) {
      return <div role="alert">{errorMessage}</div>;
    }
    if (data === null) {
      return <div>Loading table</div>;
    }
    return (
      <div>
        <h1>{title}</h1>
        <table>
          <tbody>
            {data.map(item => (
              <tr key={item.getName()}>
                {columns.map(col => {
                  if (typeof col === 'string') {
                    return (
                      <td key={col} data-testid={`cell-${col}`}>
                        {col === 'name'
                          ? item.getName()
                          : col === 'namespace'
                          ? item.getNamespace()
                          : col}
                      </td>
                    );
                  }
                  const value = col.getValue ? String(col.getValue(item)) : undefined;
                  const content = col.render ? col.render(item) : value;
                  return (
                    <td key={col.id} data-testid={`cell-${col.id}`} data-value={value}>
                      {content}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({
  getCluster: () => 'cluster-a',
  filterResource: () => true,
}));

vi.mock('../../config', () => ({
  useVeleroNamespace: () => 'velero',
  useVeleroNamespaceRequests: () => [{ cluster: 'cluster-a', namespaces: ['velero'] }],
  getVeleroNamespaceListOptions: () => ({ namespace: 'velero', clusters: ['cluster-a'] }),
}));

vi.mock('../../hooks/useVeleroInstalled', () => ({
  useVeleroInstalled: () => ({ installed: true, loading: false, error: null }),
}));

vi.mock('../../hooks/useVeleroAccess', () => ({
  useVeleroAccess: () => ({ loading: false, canCreateSchedule: false }),
}));

vi.mock('../../hooks/useVeleroData', () => ({
  useVeleroData: () => ({
    loading: state.backupsLoading,
    error: state.backupsError,
    schedules: [],
    backups: [],
    latestBackupBySchedule: state.latestBackupBySchedule,
    getCoverageForWorkload: () => [],
    getSchedulesForNamespace: () => [],
  }),
}));

function makeSchedule(
  name: string,
  overrides: Partial<VeleroScheduleInterface> = {}
): VeleroSchedule {
  const json: VeleroScheduleInterface = {
    apiVersion: 'velero.io/v1',
    kind: 'Schedule',
    metadata: {
      name,
      namespace: 'velero',
      uid: `uid-${name}`,
      creationTimestamp: '2026-01-01T00:00:00Z',
      ...overrides.metadata,
    },
    spec: {
      schedule: '0 2 * * *',
      template: {},
      ...overrides.spec,
    },
    status: {
      phase: 'Enabled',
      ...overrides.status,
    },
  };
  return new (VeleroSchedule as unknown as new (
    j: VeleroScheduleInterface,
    c?: string
  ) => VeleroSchedule)(json, 'cluster-a');
}

describe('ScheduleList', () => {
  beforeEach(() => {
    state.schedules = null;
    state.schedulesError = null;
    state.backupsLoading = false;
    state.backupsError = null;
    state.latestBackupBySchedule = new Map();
    state.useScheduleList.mockImplementation(() => [state.schedules, state.schedulesError]);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    state.useScheduleList.mockReset();
  });

  it('renders the schedules table with "Unavailable" cells when backupsError is set', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-03T12:00:00Z'));

    state.schedules = [
      makeSchedule('daily-backup', {
        spec: { schedule: '@every 24h', template: {} },
      }),
    ];
    state.backupsError = new Error('backups forbidden');
    state.latestBackupBySchedule.set(scheduleBackupLookupKey('cluster-a', 'daily-backup'), {
      name: 'stale-backup',
      namespace: 'velero',
      cluster: 'cluster-a',
      scheduleName: 'daily-backup',
      phase: 'Completed',
      completionTimestamp: '2026-01-02T03:04:05Z',
    });

    render(<ScheduleList />);

    expect(screen.getByText('daily-backup')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('backups forbidden')).toBeNull();
    expect(screen.getByTestId('cell-last-backup').textContent).toBe('Unavailable');
    expect(screen.getByTestId('cell-last-backup').getAttribute('data-value')).toBe('Unavailable');
    expect(screen.getByTestId('cell-last-status').textContent).toBe('Unavailable');
    expect(screen.getByTestId('cell-last-status').getAttribute('data-value')).toBe('Unavailable');

    const expectedFromSchedule = formatNextScheduledRun(
      '@every 24h',
      new Date('2026-01-03T12:00:00Z'),
      new Date('2026-01-01T00:00:00Z')
    );
    const fromStaleBackup = formatNextScheduledRun(
      '@every 24h',
      new Date('2026-01-03T12:00:00Z'),
      new Date('2026-01-02T03:04:05Z')
    );
    expect(expectedFromSchedule).not.toBe(fromStaleBackup);
    expect(screen.getByTestId('cell-next-run').textContent).toBe(expectedFromSchedule);
  });

  it('renders the schedules table with "Loading…" cells while backups are loading', () => {
    state.schedules = [makeSchedule('hourly-backup')];
    state.backupsLoading = true;

    render(<ScheduleList />);

    expect(screen.getByText('hourly-backup')).toBeTruthy();
    expect(screen.getByTestId('cell-next-run').textContent).toBe('Loading…');
    expect(screen.getByTestId('cell-next-run').getAttribute('data-value')).toBe('Loading…');
    expect(screen.getByTestId('cell-last-backup').textContent).toBe('Loading…');
    expect(screen.getByTestId('cell-last-backup').getAttribute('data-value')).toBe('Loading…');
    expect(screen.getByTestId('cell-last-status').textContent).toBe('Loading…');
    expect(screen.getByTestId('cell-last-status').getAttribute('data-value')).toBe('Loading…');
  });

  it('shows the error message when schedulesError is set', () => {
    state.schedules = [makeSchedule('daily-backup')];
    state.schedulesError = new Error('schedules list failed');

    render(<ScheduleList />);

    expect(screen.getByRole('alert').textContent).toBe('schedules list failed');
    expect(screen.queryByText('daily-backup')).toBeNull();
  });

  it('renders the last backup name and phase in the normal case', () => {
    state.schedules = [makeSchedule('nightly-backup')];
    state.latestBackupBySchedule.set(scheduleBackupLookupKey('cluster-a', 'nightly-backup'), {
      name: 'nightly-backup-20260102020000',
      namespace: 'velero',
      cluster: 'cluster-a',
      scheduleName: 'nightly-backup',
      phase: 'Completed',
    });

    render(<ScheduleList />);

    expect(screen.getByText('nightly-backup')).toBeTruthy();
    expect(screen.getByText('nightly-backup-20260102020000')).toBeTruthy();
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByTestId('cell-last-backup').getAttribute('data-value')).toBe(
      'nightly-backup-20260102020000'
    );
    expect(screen.getByTestId('cell-last-status').getAttribute('data-value')).toBe('Completed');
  });
});
