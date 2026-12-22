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

/**
 * @vitest-environment jsdom
 */
import { request } from '@kinvolk/headlamp-plugin/lib/ApiProxy';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingWorkloadSummaryItem } from '../../resources/workloadFormatters';
import { pendingWorkloadsRefreshMs } from '../../utils/kueueVisibility';
import PendingWorkloadsSection from './PendingWorkloadsSection';

vi.mock('@kinvolk/headlamp-plugin/lib/ApiProxy', () => ({ request: vi.fn() }));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ K8s: {} }));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  SectionBox: ({ children }: any) => <section>{children}</section>,
  DateLabel: ({ date }: any) => <time>{date}</time>,
  Link: ({ activeCluster, params, children }: any) => (
    <a href={`/${activeCluster}/${params.namespace}/${params.name}`}>{children}</a>
  ),
  SimpleTable: ({ data, columns }: any) => (
    <table>
      <tbody>
        {data.map((item: PendingWorkloadSummaryItem) => (
          <tr key={item.metadata.name}>
            {columns.map(({ label, getter }: any) => (
              <td key={label}>{getter(item)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

const api = vi.mocked(request);
const first = {
  metadata: { name: 'urgent', namespace: 'team', creationTimestamp: '2026-01-02T00:00:00Z' },
  positionInLocalQueue: 0,
  positionInClusterQueue: 4,
  localQueueName: 'batch',
  priority: 100,
};
const second = {
  ...first,
  metadata: { name: 'earlier', namespace: 'team', creationTimestamp: '2026-01-01T00:00:00Z' },
  positionInLocalQueue: 1,
  positionInClusterQueue: 7,
  priority: 0,
};

function localQueue(cluster = 'east') {
  return <PendingWorkloadsSection localQueueName="batch" namespace="team" cluster={cluster} />;
}

async function refresh() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(pendingWorkloadsRefreshMs);
  });
}

function cells(row: HTMLElement) {
  return within(row)
    .getAllByRole('cell')
    .map(cell => cell.textContent);
}

describe('PendingWorkloadsSection', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    api.mockReset();
  });

  it('uses local positions and server order, keeping zero priority and namespaced links', async () => {
    api.mockResolvedValueOnce({ items: [first, second] });
    render(localQueue());
    const rows = await screen.findAllByRole('row');
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith(
      '/apis/visibility.kueue.x-k8s.io/v1beta2/namespaces/team/localqueues/batch/pendingworkloads?limit=1000&offset=0',
      { cluster: 'east' },
      false
    );
    expect(cells(rows[0])).toEqual(['1', 'urgent', '100', first.metadata.creationTimestamp]);
    expect(cells(rows[1])).toEqual(['2', 'earlier', '0', second.metadata.creationTimestamp]);
    expect(screen.getByText('urgent').getAttribute('href')).toBe('/east/team/urgent');
  });

  it('keeps cluster positions and LocalQueue links on the ClusterQueue page', async () => {
    api.mockResolvedValueOnce({ items: [first] });
    render(<PendingWorkloadsSection clusterQueueName="shared" cluster="west" />);
    const row = await screen.findByRole('row');
    expect(api).toHaveBeenCalledWith(
      '/apis/visibility.kueue.x-k8s.io/v1beta2/clusterqueues/shared/pendingworkloads?limit=1000&offset=0',
      { cluster: 'west' },
      false
    );
    expect(cells(row)).toEqual([
      '5',
      'urgent',
      'team',
      'batch',
      '100',
      first.metadata.creationTimestamp,
    ]);
    expect(screen.getByText('batch').getAttribute('href')).toBe('/west/team/batch');
  });

  it('skips a LocalQueue without a namespace', () => {
    render(<PendingWorkloadsSection localQueueName="batch" />);
    expect(api).not.toHaveBeenCalled();
  });

  it('drops old rows when switching to the same queue on a different cluster', async () => {
    api.mockResolvedValueOnce({ items: [first] }).mockResolvedValueOnce({ items: [second] });
    const { rerender } = render(localQueue());
    await screen.findByText('urgent');
    rerender(localQueue('west'));
    expect(screen.queryByText('urgent')).toBeNull();
    const link = await screen.findByText('earlier');
    expect(link.getAttribute('href')).toBe('/west/team/earlier');
    expect(cells(screen.getByRole('row'))[0]).toBe('2');
  });

  it('refreshes and hides the section for empty, forbidden or unavailable responses', async () => {
    vi.useFakeTimers();
    api
      .mockResolvedValueOnce({ items: [first] })
      .mockResolvedValueOnce({ items: [] })
      .mockRejectedValueOnce({ status: 403 })
      .mockRejectedValueOnce({ status: 404 })
      .mockResolvedValueOnce({ items: [second] });
    await act(async () => {
      render(localQueue());
    });
    expect(screen.getByText('urgent')).toBeTruthy();
    for (let i = 0; i < 3; i++) {
      await refresh();
      expect(screen.queryByRole('table')).toBeNull();
    }
    await refresh();
    expect(screen.getByText('earlier')).toBeTruthy();
  });
});
