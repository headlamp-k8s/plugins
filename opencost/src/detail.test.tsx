/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  cluster: 'alpha',
  adminSettings: {},
  rows: [] as Array<{ name: string; value: unknown }>,
  timespan: '24h',
  serviceDetails: null as [string, string] | null,
}));
const request = vi.hoisted(() => ({
  fetch: vi.fn(),
  installed: vi.fn<() => Promise<[boolean, string?, string?]>>(async () => [true]),
}));
const utils = vi.hoisted(() => ({
  serviceDetails: vi.fn(
    async () => state.serviceDetails ?? ['namespace', `${state.cluster}-service`]
  ),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { useCluster: () => state.cluster },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  EmptyContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Loader: ({ title }: { title?: string }) => <div>{title}</div>,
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
  getServiceDetails: utils.serviceDetails,
}));

import { OpencostDetailSection } from './detail';

describe('OpenCost detail settings changes', () => {
  beforeEach(() => {
    state.cluster = 'alpha';
    state.rows = [];
    state.timespan = '24h';
    state.serviceDetails = null;
    request.fetch.mockReset();
    request.installed.mockReset();
    request.installed.mockResolvedValue([true]);
    utils.serviceDetails.mockClear();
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

  it('does not fetch OpenCost data and shows install prompt when not installed', async () => {
    request.installed.mockResolvedValueOnce([false]);
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };

    render(<OpencostDetailSection {...props} />);

    await waitFor(() =>
      expect(screen.getByText(/Install Opencost for accessing cost info/i)).toBeTruthy()
    );
    expect(request.fetch).not.toHaveBeenCalled();
  });

  it('does not fetch OpenCost data and shows error when isOpenCostInstalled fails', async () => {
    request.installed.mockRejectedValueOnce(new Error('Cluster error'));
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };

    render(<OpencostDetailSection {...props} />);

    await waitFor(() => expect(screen.getByText('Cluster error')).toBeTruthy());
    expect(request.fetch).not.toHaveBeenCalled();
  });

  it('does not fetch OpenCost data and shows error when service details are empty', async () => {
    state.serviceDetails = ['', ''];
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };

    render(<OpencostDetailSection {...props} />);

    await waitFor(() =>
      expect(screen.getByText('OpenCost service details are unavailable.')).toBeTruthy()
    );
    expect(request.fetch).not.toHaveBeenCalled();
  });

  it('shows an error message instead of loading forever when fetchOpencostData fails', async () => {
    request.fetch.mockRejectedValueOnce(new Error('OpenCost 500'));
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };

    render(<OpencostDetailSection {...props} />);

    await waitFor(() => expect(screen.getByText('OpenCost 500')).toBeTruthy());
    expect(screen.queryByText('Fetching Data')).toBeNull();
  });

  it('handles non-array OpenCost response data without throwing', async () => {
    request.fetch.mockResolvedValue({ data: null });
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };

    render(<OpencostDetailSection {...props} />);

    await waitFor(() => expect(screen.getByText('No data to be shown.')).toBeTruthy());
  });

  it('resets installed state while re-checking after switching clusters', async () => {
    let resolveBetaCheck!: (value: [boolean, string?, string?]) => void;
    const betaCheck = new Promise<[boolean, string?, string?]>(resolve => {
      resolveBetaCheck = resolve;
    });
    request.installed.mockResolvedValueOnce([true]).mockImplementationOnce(() => betaCheck);
    request.fetch.mockResolvedValue({
      data: [{ pod: { cpuCost: 2, ramCost: 2, pvCost: 2, gpuCost: 2, totalCost: 8 } }],
    });
    const props = {
      resource: { jsonData: { metadata: { name: 'pod' } } },
      type: 'pod',
    };

    const { rerender } = render(<OpencostDetailSection {...props} />);
    await waitFor(() => expect(state.rows[0]?.value).toBe('$ 2'));
    request.fetch.mockClear();
    utils.serviceDetails.mockClear();

    state.cluster = 'beta';
    rerender(<OpencostDetailSection {...props} />);

    await waitFor(() => expect(screen.getByText('Checking OpenCost installation')).toBeTruthy());
    expect(request.fetch).not.toHaveBeenCalled();
    expect(utils.serviceDetails).not.toHaveBeenCalled();

    await act(async () => {
      resolveBetaCheck([false]);
      await betaCheck;
    });

    await waitFor(() =>
      expect(screen.getByText(/Install Opencost for accessing cost info/i)).toBeTruthy()
    );
    expect(request.fetch).not.toHaveBeenCalled();
    expect(utils.serviceDetails).not.toHaveBeenCalled();
  });
});
