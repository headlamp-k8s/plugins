/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  cluster: 'alpha',
  adminSettings: {},
  rows: [] as Array<{ name: string; value: unknown }>,
  timespan: '24h',
}));
const request = vi.hoisted(() => ({
  fetch: vi.fn(),
  installed: vi.fn<() => Promise<[boolean, string?, string?]>>(async () => [true]),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { useCluster: () => state.cluster },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  EmptyContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Loader: () => <div />,
  NameValueTable: ({ rows }: { rows: Array<{ name: string; value: unknown }> }) => {
    state.rows = rows;
    return <div />;
  },
  SectionBox: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SectionHeader: () => <div />,
}));

vi.mock('react-redux', () => ({
  useSelector: () => state.adminSettings,
}));

vi.mock('recharts', () => ({
  Area: () => null,
  AreaChart: () => null,
  CartesianGrid: () => null,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => children,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

vi.mock('./request', () => ({
  fetchOpencostData: (...args: unknown[]) => request.fetch(...args),
  isOpenCostInstalled: request.installed,
}));

vi.mock('./utils', () => ({
  getDisplayCurrency: () => '$',
  getDisplayTimespan: () => state.timespan,
  getServiceDetails: async () => ['namespace', `${state.cluster}-service`],
}));

import { OpencostDetailSection } from './detail';

describe('OpenCost detail settings changes', () => {
  beforeEach(() => {
    state.cluster = 'alpha';
    state.rows = [];
    state.timespan = '24h';
    request.fetch.mockReset();
    request.installed.mockReset();
    request.installed.mockResolvedValue([true]);
  });

  it('does not let a stale request overwrite data for the current cluster', async () => {
    let resolveStale!: (value: unknown) => void;
    const stale = new Promise(resolve => {
      resolveStale = resolve;
    });
    request.fetch.mockImplementation(
      (
        _namespace: string,
        service: string,
        _timespan: string,
        _type: string,
        aggregate: boolean
      ) => {
        if (service === 'alpha-service' && aggregate) return stale;
        if (aggregate) {
          return Promise.resolve({
            data: [{ pod: { cpuCost: 2, ramCost: 2, pvCost: 2, gpuCost: 2, totalCost: 8 } }],
          });
        }
        return Promise.resolve({ data: [{}] });
      }
    );

    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };
    const { rerender } = render(<OpencostDetailSection {...props} />);
    await waitFor(() =>
      expect(request.fetch).toHaveBeenCalledWith(
        'namespace',
        'alpha-service',
        '24h',
        'pod',
        true,
        'alpha'
      )
    );

    state.cluster = 'beta';
    rerender(<OpencostDetailSection {...props} />);
    await waitFor(() => expect(state.rows[0]?.value).toBe('$ 2'));

    await act(async () => {
      resolveStale({
        data: [{ pod: { cpuCost: 1, ramCost: 1, pvCost: 1, gpuCost: 1, totalCost: 4 } }],
      });
      await stale;
    });

    expect(state.rows[0]?.value).toBe('$ 2');
  });

  it('refreshes an untouched view when the effective default timespan changes', async () => {
    request.fetch.mockResolvedValue({ data: [{}] });
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };
    const { rerender } = render(<OpencostDetailSection {...props} />);
    await waitFor(() =>
      expect(request.fetch).toHaveBeenCalledWith(
        'namespace',
        'alpha-service',
        '24h',
        'pod',
        true,
        'alpha'
      )
    );

    state.timespan = '48h';
    rerender(<OpencostDetailSection {...props} />);

    await waitFor(() =>
      expect(request.fetch).toHaveBeenCalledWith(
        'namespace',
        'alpha-service',
        '48h',
        'pod',
        true,
        'alpha'
      )
    );
  });

  it('loads data after a later cluster probe finds OpenCost installed', async () => {
    request.installed
      .mockResolvedValueOnce([false])
      .mockResolvedValueOnce([true, 'opencost:9003', 'opencost']);
    request.fetch.mockResolvedValue({
      data: [{ pod: { cpuCost: 2, ramCost: 2, pvCost: 2, gpuCost: 2, totalCost: 8 } }],
    });
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };
    const { rerender } = render(<OpencostDetailSection {...props} />);
    await waitFor(() => expect(request.installed).toHaveBeenCalledTimes(1));

    state.cluster = 'beta';
    rerender(<OpencostDetailSection {...props} />);

    await waitFor(() =>
      expect(request.fetch).toHaveBeenCalledWith(
        'namespace',
        'beta-service',
        '24h',
        'pod',
        true,
        'beta'
      )
    );
  });

  it('shows the cost of the resource in its own namespace', async () => {
    const cost = (value: number) => ({ cpuCost: value, totalCost: value });
    request.fetch.mockResolvedValue({
      data: [{ 'team-a/web': cost(3), 'team-b/web': cost(5) }],
    });

    render(
      <OpencostDetailSection
        resource={{ jsonData: { metadata: { name: 'web', namespace: 'team-b' } } }}
        type="deployment"
      />
    );

    await waitFor(() => expect(state.rows[0]?.value).toBe('$ 5'));
  });
});
