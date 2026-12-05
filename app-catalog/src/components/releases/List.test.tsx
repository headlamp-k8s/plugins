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

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import ReleaseList from './List';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (message: string) => message }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  SectionBox: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SectionHeader: ({ actions }: { actions: React.ReactNode }) => <>{actions}</>,
  SimpleTable: ({
    data,
    columns,
  }: {
    data: ReturnType<typeof release>[] | null;
    columns: {
      label: string;
      sort?: (a: ReturnType<typeof release>, b: ReturnType<typeof release>) => number;
    }[];
  }) => {
    const [sortBy, setSortBy] = React.useState('');
    const compare = columns.find(column => column.label === sortBy)?.sort;
    const rows = compare ? [...(data ?? [])].sort(compare) : data;
    return (
      <>
        {columns
          .filter(column => typeof column.sort === 'function')
          .map(column => (
            <button key={column.label} type="button" onClick={() => setSortBy(column.label)}>
              {column.label}
            </button>
          ))}
        <ul aria-label="Releases">
          {rows?.map(row => (
            <li key={row.name}>{row.name}</li>
          ))}
        </ul>
      </>
    );
  },
}));

const { enqueueSnackbar } = vi.hoisted(() => ({ enqueueSnackbar: vi.fn() }));
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }));
vi.mock('../../api/charts', () => ({ fetchLatestAppVersion: async () => '' }));
vi.mock('../../api/releases', () => ({
  listReleases: vi.fn(),
  deleteRelease: vi.fn(),
  getActionStatus: vi.fn(),
  getReleaseHistory: vi.fn(),
  rollbackRelease: vi.fn(),
}));
vi.mock('./BulkActionsToolbar', () => ({ BulkActionsToolbar: () => null }));
vi.mock('./BulkDeleteDialog', () => ({ BulkDeleteDialog: () => null }));
vi.mock('./DeleteConfirmDialog', () => ({ DeleteConfirmDialog: () => null }));
vi.mock('./EditorDialog', () => ({ EditorDialog: () => null }));
vi.mock('./ReleaseActionsMenu', () => ({ ReleaseActionsMenu: () => null }));
vi.mock('./RollbackDialog', () => ({ RollbackDialog: () => null }));

function release(
  name: string,
  namespace: string,
  chartName: string,
  appVersion: string,
  status: string
) {
  return {
    name,
    namespace,
    version: 1,
    chart: { metadata: { name: chartName, version: '1.0.0', appVersion } },
    info: { status, last_deployed: '2026-01-01T00:00:00Z' },
  };
}

const releases = [
  release('widget-prod', 'production', 'widget', '2.10.0', 'deployed'),
  release('widget-test', 'testing', 'widget', '2.9.0', 'failed'),
  release('cache-test', 'testing', 'redis', '2.10.0-rc.1', 'pending-install'),
];

const visibleReleases = () =>
  within(screen.getByRole('list', { name: 'Releases' }))
    .queryAllByRole('listitem')
    .map(row => row.textContent);

describe('ReleaseList', () => {
  it.each([
    ['CACHE-test', ['cache-test']],
    ['TESTING', ['widget-test', 'cache-test']],
    [' Redis ', ['cache-test']],
  ])('finds releases matching %s', async (query, names) => {
    render(<ReleaseList fetchReleases={async () => ({ releases })} />);
    await waitFor(() => expect(visibleReleases()).toHaveLength(3));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: query } });
    await waitFor(() => expect(visibleReleases()).toEqual(names));
  });

  it('combines the status, namespace, and text filters', async () => {
    render(<ReleaseList fetchReleases={async () => ({ releases })} />);
    await waitFor(() => expect(visibleReleases()).toHaveLength(3));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), {
      target: { value: 'widget' },
    });
    await waitFor(() => expect(visibleReleases()).toEqual(['widget-prod', 'widget-test']));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Namespace' }));
    fireEvent.click(await screen.findByRole('option', { name: 'testing' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'deployed' }));
    expect(visibleReleases()).toEqual([]);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'failed' }));
    expect(visibleReleases()).toEqual(['widget-test']);
  });

  it.each([
    ['Name', ['cache-test', 'widget-prod', 'widget-test']],
    ['Current Version', ['widget-test', 'cache-test', 'widget-prod']],
    ['Status', ['widget-prod', 'widget-test', 'cache-test']],
  ])('orders releases by %s', async (column, names) => {
    render(
      <ReleaseList
        fetchReleases={async () => ({ releases: [releases[1], releases[0], releases[2]] })}
      />
    );
    await waitFor(() => expect(visibleReleases()).toHaveLength(3));
    fireEvent.click(screen.getByRole('button', { name: column }));
    expect(visibleReleases()).toEqual(names);
  });
});
