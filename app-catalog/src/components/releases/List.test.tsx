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
import { listSupersededReleases } from '../../api/releases';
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
      header?: React.ReactNode;
      sort?: (a: ReturnType<typeof release>, b: ReturnType<typeof release>) => number;
      getter?: (row: ReturnType<typeof release>) => React.ReactNode;
    }[];
  }) => {
    const [sortBy, setSortBy] = React.useState('');
    const [onLaterPage, setOnLaterPage] = React.useState(false);
    const [currentData, setCurrentData] = React.useState(data);
    // SimpleTable keeps the previous data on later pages until refreshed.
    React.useEffect(() => {
      if (!onLaterPage) setCurrentData(data);
    }, [data, onLaterPage]);
    const compare = columns.find(column => column.label === sortBy)?.sort;
    const sortedRows = compare ? [...(currentData ?? [])].sort(compare) : currentData;
    const rows = onLaterPage ? sortedRows?.slice(2, 4) : sortedRows;
    return (
      <>
        <button type="button" onClick={() => setOnLaterPage(true)}>
          Next page
        </button>
        {columns[0].header}
        {columns
          .filter(column => typeof column.sort === 'function')
          .map(column => (
            <button key={column.label} type="button" onClick={() => setSortBy(column.label)}>
              {column.label}
            </button>
          ))}
        <ul aria-label="Releases">
          {rows?.map(row => (
            <li key={`${row.namespace}/${row.name}/${row.version}`} data-revision={row.version}>
              {row.name}
              {columns.find(column => column.label === 'Actions')?.getter?.(row)}
            </li>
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
  listSupersededReleases: vi.fn(),
  deleteRelease: vi.fn(),
  getActionStatus: vi.fn(),
  getReleaseHistory: vi.fn(),
  rollbackRelease: vi.fn(),
}));
vi.mock('./BulkActionsToolbar', () => ({ BulkActionsToolbar: () => null }));
vi.mock('./BulkDeleteDialog', () => ({ BulkDeleteDialog: () => null }));
vi.mock('./DeleteConfirmDialog', () => ({ DeleteConfirmDialog: () => null }));
vi.mock('./EditorDialog', () => ({ EditorDialog: () => null }));
vi.mock('./ReleaseActionsMenu', () => ({
  ReleaseActionsMenu: () => <button type="button" aria-label="Release actions" />,
}));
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

  it('updates the displayed releases when changing status on a later page', async () => {
    render(<ReleaseList fetchReleases={async () => ({ releases })} />);
    await waitFor(() => expect(visibleReleases()).toHaveLength(3));
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(visibleReleases()).toEqual(['cache-test']);

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'failed' }));
    expect(visibleReleases()).toEqual(['widget-test']);
  });

  it('fetches superseded revisions on demand and displays them without release actions', async () => {
    const first = release('widget-prod', 'production', 'widget', '1.0.0', 'superseded');
    const second = { ...first, version: 2 };
    const latest = { ...releases[0], version: 3 };
    vi.mocked(listSupersededReleases).mockResolvedValue({ releases: [first, second, second] });
    render(<ReleaseList fetchReleases={async () => ({ releases: [latest] })} />);
    await screen.findByRole('button', { name: 'Release actions' });
    expect(screen.getByLabelText('Select all releases')).toBeTruthy();
    expect(listSupersededReleases).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'superseded' }));
    await waitFor(() => expect(visibleReleases()).toEqual(['widget-prod', 'widget-prod']));
    const rows = within(screen.getByRole('list', { name: 'Releases' })).getAllByRole('listitem');
    expect(rows.map(row => row.getAttribute('data-revision'))).toEqual(['1', '2']);
    expect(screen.queryByRole('button', { name: 'Release actions' })).toBeNull();
    expect(screen.queryByLabelText('Select all releases')).toBeNull();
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
