/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import './index';
import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';

const registered = vi.hoisted(() => ({
  processor: undefined as ((args: any) => any) | undefined,
  cluster: 'production',
  selectedClusters: ['production'],
  enabled: { production: true } as Record<string, boolean>,
  currency: { production: '$' } as Record<string, string>,
}));
const requests = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { useCluster: () => registered.cluster },
  registerDetailsViewHeaderAction: vi.fn(),
  registerDetailsViewSectionsProcessor: vi.fn(),
  registerPluginSettings: vi.fn(),
  registerResourceTableColumnsProcessor: (processor: (args: any) => any) => {
    registered.processor = processor;
  },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({
  getCluster: () => registered.cluster,
  getClusterGroup: () => registered.selectedClusters,
}));

vi.mock('./detail', () => ({ OpencostDetailSection: () => null }));
vi.mock('./settings', () => ({ Settings: () => null }));
vi.mock('./request', () => ({
  fetchOpencostData: requests.fetch,
}));
vi.mock('./utils', () => ({
  getDisplayCurrency: (cluster = registered.cluster) => registered.currency[cluster] ?? '$',
  getDisplayTimespan: () => '14d',
  getServiceDetails: async (cluster = registered.cluster) => [
    'opencost',
    `${cluster}-opencost:9003`,
  ],
  hasSchemaSettingsAPI: () => true,
  isEnabledInListView: (cluster = registered.cluster) => registered.enabled[cluster] !== false,
}));

afterEach(cleanup);

describe('OpenCost table settings integration', () => {
  it('renders without using Redux context inside the useBetween shared hook', async () => {
    requests.fetch.mockResolvedValue({
      data: [{ pod: { totalCost: 7 } }],
    });
    const store = configureStore({
      reducer: () => ({ adminSettings: {} }),
    });
    const columns = registered.processor?.({
      id: 'headlamp-pods',
      columns: [
        { id: 'name', label: 'Name' },
        { id: 'actions', label: 'Actions' },
      ],
    });
    const cost = columns.find((column: any) => column.id === 'opencost');

    const view = render(
      <Provider store={store}>
        {cost.render({ jsonData: { metadata: { name: 'pod' } } }, 'pod')}
      </Provider>
    );

    await waitFor(() => expect(view.container.textContent).toContain('$ 7'));
  });

  it('ignores a superseded response after the cluster changes', async () => {
    requests.fetch.mockReset();
    registered.cluster = 'old-cluster';
    let resolveOld!: (value: unknown) => void;
    let resolveNew!: (value: unknown) => void;
    requests.fetch
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveOld = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveNew = resolve;
          })
      );
    registered.cluster = 'old-cluster';
    const store = configureStore({
      reducer: () => ({ adminSettings: {} }),
    });
    const cost = registered
      .processor?.({
        id: 'headlamp-services',
        columns: [
          { id: 'name', label: 'Name' },
          { id: 'actions', label: 'Actions' },
        ],
      })
      .find((column: any) => column.id === 'opencost');
    const view = render(
      <Provider store={store}>{cost.render({ jsonData: { metadata: { name: 'pod' } } })}</Provider>
    );
    await waitFor(() => expect(requests.fetch).toHaveBeenCalled());

    registered.cluster = 'new-cluster';
    view.rerender(
      <Provider store={store}>{cost.render({ jsonData: { metadata: { name: 'pod' } } })}</Provider>
    );
    await waitFor(() => expect(requests.fetch).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveNew({ data: [{ pod: { totalCost: 22 } }] });
    });
    await waitFor(() => expect(view.container.textContent).toContain('$ 22'));
    await act(async () => {
      resolveOld({ data: [{ pod: { totalCost: 7 } }] });
    });
    expect(view.container.textContent).toContain('$ 22');
  });

  it('resolves and caches table data per resource cluster', async () => {
    requests.fetch.mockReset();
    registered.selectedClusters = ['alpha', 'beta'];
    registered.cluster = 'alpha';
    registered.enabled = { alpha: true, beta: true };
    registered.currency = { alpha: '$', beta: '€' };
    requests.fetch.mockImplementation((...args: unknown[]) => {
      void args;
      return Promise.resolve({
        data: [
          {
            alpha: { totalCost: 7 },
            beta: { totalCost: 11 },
          },
        ],
      });
    });
    const store = configureStore({ reducer: () => ({ adminSettings: {} }) });
    const cost = registered
      .processor?.({
        id: 'headlamp-pods',
        columns: [
          { id: 'name', label: 'Name' },
          { id: 'actions', label: 'Actions' },
        ],
      })
      .find((column: any) => column.id === 'opencost');
    const view = render(
      <Provider store={store}>
        <>
          {cost.render({
            cluster: 'alpha',
            jsonData: { metadata: { name: 'alpha' } },
          })}
          {cost.render({
            cluster: 'beta',
            jsonData: { metadata: { name: 'beta' } },
          })}
        </>
      </Provider>
    );

    await waitFor(() => {
      expect(view.container.textContent).toContain('$ 7');
      expect(view.container.textContent).toContain('€ 11');
    });
    expect(requests.fetch).toHaveBeenCalledWith(
      'opencost',
      'alpha-opencost:9003',
      '14d',
      'pod',
      true,
      'alpha'
    );
    expect(requests.fetch).toHaveBeenCalledWith(
      'opencost',
      'beta-opencost:9003',
      '14d',
      'pod',
      true,
      'beta'
    );
  });

  it('refetches mounted cells after administrator settings change', async () => {
    requests.fetch.mockReset();
    registered.cluster = 'production';
    registered.selectedClusters = ['production'];
    registered.enabled = { production: true };
    registered.currency = { production: '$' };
    requests.fetch
      .mockResolvedValueOnce({ data: [{ pod: { totalCost: 7 } }] })
      .mockResolvedValueOnce({ data: [{ pod: { totalCost: 9 } }] });
    let adminSettings = { revision: 1 };
    const store = configureStore({
      preloadedState: { adminSettings },
      reducer: (state = { adminSettings }, action) =>
        action.type === 'admin/change' ? { adminSettings: (action as any).payload } : state,
    });
    const cost = registered
      .processor?.({
        id: 'headlamp-pods',
        columns: [{ id: 'name' }, { id: 'actions' }],
      })
      .find((column: any) => column.id === 'opencost');
    const view = render(
      <Provider store={store}>
        {cost.render({ cluster: 'production', jsonData: { metadata: { name: 'pod' } } })}
      </Provider>
    );
    await waitFor(() => expect(view.container.textContent).toContain('$ 7'));

    adminSettings = { revision: 2 };
    act(() => store.dispatch({ type: 'admin/change', payload: adminSettings }));

    await waitFor(() => expect(requests.fetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(view.container.textContent).toContain('$ 9'));
  });

  it('keeps same-named resources in different namespaces apart', async () => {
    requests.fetch.mockReset();
    registered.cluster = 'namespaces';
    registered.selectedClusters = ['namespaces'];
    registered.enabled = { namespaces: true };
    requests.fetch.mockResolvedValue({
      data: [{ 'team-a/web': { totalCost: 3 }, 'team-b/web': { totalCost: 5 } }],
    });
    const store = configureStore({ reducer: () => ({ adminSettings: {} }) });
    const cost = registered
      .processor?.({
        id: 'headlamp-deployments',
        columns: [{ id: 'name' }, { id: 'actions' }],
      })
      .find((column: any) => column.id === 'opencost');
    const inNamespace = (namespace: string) => ({
      cluster: 'namespaces',
      jsonData: { metadata: { name: 'web', namespace } },
    });
    const view = render(
      <Provider store={store}>
        {cost.render(inNamespace('team-a'))} {cost.render(inNamespace('team-b'))}
      </Provider>
    );

    await waitFor(() => expect(view.container.textContent).toBe('$ 3 $ 5'));
    expect(cost.sort(inNamespace('team-a'), inNamespace('team-b'))).toBe(-2);
  });
});
