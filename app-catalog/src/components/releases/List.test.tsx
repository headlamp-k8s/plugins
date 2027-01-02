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

import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReleaseList from './List';

const { mockDeleteRelease, mockGetActionStatus, mockEnqueueSnackbar, mockFetchLatestAppVersion } =
  vi.hoisted(() => ({
    mockDeleteRelease: vi.fn(),
    mockGetActionStatus: vi.fn(),
    mockEnqueueSnackbar: vi.fn(),
    mockFetchLatestAppVersion: vi.fn(),
  }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  DateLabel: ({ date }: { date: number }) => <span>{date}</span>,
  Dialog: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title?: string;
    children: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  SectionBox: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SectionHeader: ({ title, actions }: { title: string; actions?: React.ReactNode[] }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
  SimpleTable: ({
    columns,
    data,
  }: {
    columns: Array<{
      label: string;
      header?: React.ReactNode;
      getter: (row: any) => React.ReactNode;
    }>;
    data: any[] | null;
  }) => (
    <table>
      <thead>
        <tr>
          {columns.map((col, idx) => (
            <th key={idx}>{col.header ?? col.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(data ?? []).map((row, rIdx) => (
          <tr key={`${row.namespace}/${row.name}/${rIdx}`}>
            {columns.map((col, cIdx) => (
              <td key={cIdx}>{col.getter(row)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
  StatusLabel: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

vi.mock('../../api/charts', () => ({
  fetchLatestAppVersion: mockFetchLatestAppVersion,
}));

vi.mock('../../api/releases', () => ({
  deleteRelease: mockDeleteRelease,
  getActionStatus: mockGetActionStatus,
  getReleaseHistory: vi.fn(),
  listReleases: vi.fn(),
  rollbackRelease: vi.fn(),
}));

vi.mock('./EditorDialog', () => ({
  EditorDialog: () => null,
}));

vi.mock('./ReleaseActionsMenu', () => ({
  ReleaseActionsMenu: () => null,
}));

vi.mock('./ReleaseFilters', () => ({
  ReleaseFilters: () => null,
}));

vi.mock('./RollbackDialog', () => ({
  RollbackDialog: () => null,
}));

vi.mock('notistack', () => ({
  useSnackbar: () => ({ enqueueSnackbar: mockEnqueueSnackbar }),
}));

function makeRelease(namespace: string, name: string) {
  return {
    name,
    namespace,
    version: 1,
    chart: {
      metadata: {
        name: 'web-chart',
        version: '1.0.0',
        appVersion: '1.0.0',
      },
    },
    info: {
      status: 'deployed',
      last_deployed: '2026-01-01T00:00:00Z',
    },
  };
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function selectAndConfirmBulkDelete(namespacesToSelect: string[]) {
  for (const ns of namespacesToSelect) {
    const row = screen.getByText(ns).closest('tr');
    if (!row) throw new Error(`Row for namespace ${ns} not found`);
    const checkbox = row.querySelector('input[type="checkbox"]') as HTMLInputElement;
    fireEvent.click(checkbox);
  }

  fireEvent.click(screen.getByRole('button', { name: 'Delete selected releases' }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
  await flushMicrotasks();
}

describe('ReleaseList bulk-delete verification', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockDeleteRelease.mockReset();
    mockGetActionStatus.mockReset().mockResolvedValue({ status: 'success' });
    mockEnqueueSnackbar.mockReset();
    mockFetchLatestAppVersion.mockReset();
    mockFetchLatestAppVersion.mockResolvedValue('1.0.0');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stops polling promptly when fresh list omits deleted A/web with B/web still present and never targets B/web', async () => {
    const releaseA = makeRelease('A', 'web');
    const releaseB = makeRelease('B', 'web');
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [releaseA, releaseB] })
      .mockResolvedValue({ releases: [releaseB] });

    mockDeleteRelease.mockResolvedValue({});

    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.getByText('B')).toBeTruthy();

    await selectAndConfirmBulkDelete(['A']);
    expect(mockDeleteRelease).toHaveBeenCalledTimes(1);
    expect(mockDeleteRelease).toHaveBeenCalledWith('A', 'web');

    // Advance past the polling interval to run verification
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    await flushMicrotasks();

    const callsAfterVerification = fetchReleases.mock.calls.length;
    expect(callsAfterVerification).toBeLessThanOrEqual(3);

    // Advance well beyond multiple polling intervals; no further requests may be sent
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(callsAfterVerification);
    expect(mockDeleteRelease).not.toHaveBeenCalledWith('B', 'web');
    expect(screen.queryByText('A')).toBeNull();
    expect(screen.getByText('B')).toBeTruthy();
  });

  it('keeps polling when accepted delete is visible for one response then vanishes', async () => {
    const releaseA = makeRelease('A', 'web');
    const releaseB = makeRelease('B', 'web');
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [releaseA, releaseB] })
      .mockResolvedValueOnce({ releases: [releaseA, releaseB] })
      .mockResolvedValue({ releases: [releaseB] });

    mockDeleteRelease.mockResolvedValue({});

    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    await selectAndConfirmBulkDelete(['A']);

    // First verification poll: A/web still present
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await flushMicrotasks();

    // Second verification poll: A/web has vanished
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    await flushMicrotasks();

    const callsWhenDone = fetchReleases.mock.calls.length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(callsWhenDone);
    expect(screen.queryByText('A')).toBeNull();
    expect(screen.getByText('B')).toBeTruthy();
  });

  it('does not confuse a failed or malformed listing with an empty response and stops on authoritative empty list', async () => {
    const releaseA = makeRelease('A', 'web');
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [releaseA] })
      .mockRejectedValueOnce(new Error('transient list error'))
      .mockResolvedValueOnce({} as any)
      .mockResolvedValue({ releases: [] });

    mockDeleteRelease.mockResolvedValue({});

    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    await selectAndConfirmBulkDelete(['A']);

    // First verification poll rejects — must NOT treat error as deleted
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await flushMicrotasks();

    const callsAfterError = fetchReleases.mock.calls.length;

    // Second verification poll returns {} (missing releases array) — must continue polling
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await flushMicrotasks();

    const callsAfterMalformed = fetchReleases.mock.calls.length;
    expect(callsAfterMalformed).toBeGreaterThan(callsAfterError);

    // Next verification poll returns authoritative empty list [] — must poll once more and stop
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    await flushMicrotasks();

    const callsAfterEmpty = fetchReleases.mock.calls.length;
    expect(callsAfterEmpty).toBeGreaterThan(callsAfterMalformed);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(callsAfterEmpty);
    expect(mockEnqueueSnackbar).not.toHaveBeenCalledWith(
      'Bulk delete verification timeout, please refresh the page',
      expect.anything()
    );
  });

  it('stops at bounded timeout, releases busy state, and warns user', async () => {
    const releaseA = makeRelease('A', 'web');
    const fetchReleases = vi.fn().mockResolvedValue({ releases: [releaseA] });
    mockDeleteRelease.mockResolvedValue({});

    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    await selectAndConfirmBulkDelete(['A']);

    for (let i = 0; i < 62; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1100);
      });
      await flushMicrotasks();
    }

    expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
      'Bulk delete verification timeout, please refresh the page',
      { variant: 'warning' }
    );

    const callsAtTimeout = fetchReleases.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(callsAtTimeout);
  });

  it('verifies only accepted keys on partial deletion failure', async () => {
    const releaseA = makeRelease('A', 'web');
    const releaseB = makeRelease('B', 'web');
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [releaseA, releaseB] })
      .mockResolvedValue({ releases: [releaseB] });

    mockDeleteRelease.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('delete B failed'));

    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    await selectAndConfirmBulkDelete(['A', 'B']);

    expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
      'Initiated deletion of 1 release(s), failed 1',
      { variant: 'warning' }
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    await flushMicrotasks();

    const callsAfterVerification = fetchReleases.mock.calls.length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(callsAfterVerification);
    expect(mockGetActionStatus).toHaveBeenCalledTimes(1);
    expect(mockGetActionStatus).toHaveBeenCalledWith('web', 'uninstall', 'A');
    expect(mockEnqueueSnackbar).not.toHaveBeenCalledWith(
      'Bulk delete verification timeout, please refresh the page',
      expect.anything()
    );
  });

  it('preserves existing behavior for all-rejected batches without polling', async () => {
    const releaseA = makeRelease('A', 'web');
    const releaseB = makeRelease('B', 'web');
    const fetchReleases = vi.fn().mockResolvedValue({ releases: [releaseA, releaseB] });

    mockDeleteRelease.mockRejectedValue(new Error('forbidden'));

    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    const initialCalls = fetchReleases.mock.calls.length;
    await selectAndConfirmBulkDelete(['A', 'B']);

    expect(mockEnqueueSnackbar).toHaveBeenCalledWith('Failed to delete all 2 release(s)', {
      variant: 'error',
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(initialCalls);
  });

  it('cancels pending verification timers and ignores late responses on unmount', async () => {
    const releaseA = makeRelease('A', 'web');
    let resolveLateList!: (v: { releases: any[] }) => void;
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [releaseA] })
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveLateList = resolve;
          })
      );

    mockDeleteRelease.mockResolvedValue({});

    const view = render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    await selectAndConfirmBulkDelete(['A']);

    // Advance into the first poll so fetchReleases is in flight
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await flushMicrotasks();

    const callsBeforeUnmount = fetchReleases.mock.calls.length;
    view.unmount();

    // Resolve the late response after unmount
    await act(async () => {
      resolveLateList?.({ releases: [releaseA] });
      await Promise.resolve();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(callsBeforeUnmount);
  });

  it('waits for namespace-specific uninstall results even when both rows disappear', async () => {
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [makeRelease('A', 'web'), makeRelease('B', 'web')] })
      .mockResolvedValue({ releases: [] });
    mockDeleteRelease.mockResolvedValue({});
    mockGetActionStatus.mockImplementation((_name, _action, namespace) =>
      Promise.resolve(namespace === 'A' ? { status: 'success' } : { status: 'processing' })
    );
    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();
    await selectAndConfirmBulkDelete(['A', 'B']);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    expect(mockGetActionStatus).toHaveBeenCalledWith('web', 'uninstall', 'A');
    expect(mockGetActionStatus).toHaveBeenCalledWith('web', 'uninstall', 'B');
    expect(screen.queryByText('A')).toBeNull();
    expect(screen.queryByText('B')).toBeNull();
    expect(mockEnqueueSnackbar).toHaveBeenCalledWith('Successfully deleted release A/web', {
      variant: 'success',
    });
    expect(mockEnqueueSnackbar).not.toHaveBeenCalledWith(
      'Successfully deleted release B/web',
      expect.anything()
    );
    mockGetActionStatus.mockResolvedValue({ status: 'failed', message: 'forbidden by cluster' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
      'Failed to delete release B/web: forbidden by cluster',
      { variant: 'error' }
    );
    expect(mockGetActionStatus.mock.calls.filter(call => call[2] === 'A')).toHaveLength(1);
    expect(mockGetActionStatus.mock.calls.filter(call => call[2] === 'B')).toHaveLength(2);
    const count = mockGetActionStatus.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mockGetActionStatus).toHaveBeenCalledTimes(count);
  });

  it('reports rejected delete requests even after navigating away, without starting verification', async () => {
    const fetchReleases = vi
      .fn()
      .mockResolvedValue({ releases: [makeRelease('A', 'web'), makeRelease('B', 'worker')] });
    let reject!: (error: Error) => void;
    mockDeleteRelease
      .mockReturnValueOnce(
        new Promise((_, fail) => {
          reject = fail;
        })
      )
      .mockResolvedValueOnce({});
    const view = render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();
    await selectAndConfirmBulkDelete(['A', 'B']);
    view.unmount();
    await act(async () => {
      reject(new Error('forbidden'));
    });
    expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
      'Initiated deletion of 1 release(s), failed 1',
      { variant: 'warning' }
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mockGetActionStatus).not.toHaveBeenCalled();
    expect(fetchReleases).toHaveBeenCalledTimes(1);
  });

  it('retries a failed status query despite an empty list', async () => {
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [makeRelease('A', 'web')] })
      .mockResolvedValue({ releases: [] });
    mockDeleteRelease.mockResolvedValue({});
    mockGetActionStatus
      .mockRejectedValueOnce(new Error('status unavailable'))
      .mockResolvedValueOnce({})
      .mockResolvedValue({ status: 'success' });
    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();
    await selectAndConfirmBulkDelete(['A']);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(mockGetActionStatus).toHaveBeenCalledTimes(2);
    expect(mockEnqueueSnackbar).not.toHaveBeenCalledWith(
      'Successfully deleted release A/web',
      expect.anything()
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    expect(mockEnqueueSnackbar).toHaveBeenCalledWith('Successfully deleted release A/web', {
      variant: 'success',
    });
    expect(mockGetActionStatus).toHaveBeenCalledTimes(3);
  });

  it('times out an unfinished action even when its release is absent', async () => {
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [makeRelease('A', 'web')] })
      .mockResolvedValue({ releases: [] });
    mockDeleteRelease.mockResolvedValue({});
    mockGetActionStatus.mockResolvedValue({ status: 'processing' });
    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();
    await selectAndConfirmBulkDelete(['A']);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61000);
    });
    expect(mockGetActionStatus).toHaveBeenCalledTimes(60);
    expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
      'Bulk delete verification timeout, please refresh the page',
      { variant: 'warning' }
    );
    expect(mockEnqueueSnackbar).not.toHaveBeenCalledWith(
      'Successfully deleted release A/web',
      expect.anything()
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mockGetActionStatus).toHaveBeenCalledTimes(60);
  });

  it('does not refresh or publish a late action status after unmount', async () => {
    const fetchReleases = vi.fn().mockResolvedValue({ releases: [makeRelease('A', 'web')] });
    let resolveStatus!: (status: { status: string; message: string }) => void;
    mockDeleteRelease.mockResolvedValue({});
    mockGetActionStatus.mockReturnValue(
      new Promise(resolve => {
        resolveStatus = resolve;
      })
    );
    const view = render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();
    await selectAndConfirmBulkDelete(['A']);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    expect(mockGetActionStatus).toHaveBeenCalledTimes(1);
    view.unmount();
    await act(async () => {
      resolveStatus({ status: 'failed', message: 'forbidden' });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(fetchReleases).toHaveBeenCalledTimes(1);
    expect(mockGetActionStatus).toHaveBeenCalledTimes(1);
    expect(mockEnqueueSnackbar).not.toHaveBeenCalledWith(
      'Failed to delete release A/web: forbidden',
      expect.anything()
    );
  });

  it('blocks a concurrent batch while verification is active and allows a subsequent batch after completion', async () => {
    const releaseA = makeRelease('A', 'web');
    const releaseB = makeRelease('B', 'web');
    let resolveFirstPoll!: (v: { releases: any[] }) => void;
    const fetchReleases = vi
      .fn()
      .mockResolvedValueOnce({ releases: [releaseA, releaseB] })
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirstPoll = resolve;
          })
      )
      .mockResolvedValue({ releases: [] });

    mockDeleteRelease.mockResolvedValue({});

    render(<ReleaseList fetchReleases={fetchReleases} />);
    await flushMicrotasks();

    // Batch 1: delete A
    await selectAndConfirmBulkDelete(['A']);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await flushMicrotasks();

    // While Batch 1's verification poll is in flight, selecting B disables confirmation
    const rowB = screen.getByText('B').closest('tr')!;
    fireEvent.click(rowB.querySelector('input[type="checkbox"]') as HTMLInputElement);
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected releases' }));
    const deletingBtn = screen.getByRole('button', { name: 'Deleting...' }) as HTMLButtonElement;
    expect(deletingBtn.disabled).toBe(true);
    expect(mockDeleteRelease).toHaveBeenCalledTimes(1);

    // Resolve Batch 1's poll with [releaseB] -> Batch 1 finishes and releases busy state
    await act(async () => {
      resolveFirstPoll?.({ releases: [releaseB] });
      await Promise.resolve();
    });

    // Now confirmation is enabled for Batch 2 (B)
    const confirmBtn = screen.getByRole('button', { name: 'Yes' }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(false);
    fireEvent.click(confirmBtn);
    await flushMicrotasks();
    expect(mockDeleteRelease).toHaveBeenCalledWith('B', 'web');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await flushMicrotasks();

    const callsAfterBatch2 = fetchReleases.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await flushMicrotasks();

    expect(fetchReleases).toHaveBeenCalledTimes(callsAfterBatch2);
  });
});
