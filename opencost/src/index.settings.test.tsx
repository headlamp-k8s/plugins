/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import './index';
import { configureStore } from '@reduxjs/toolkit';
import { render, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

const registered = vi.hoisted(() => ({
  processor: undefined as ((args: any) => any) | undefined,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { useCluster: () => 'production' },
  registerDetailsViewHeaderAction: vi.fn(),
  registerDetailsViewSectionsProcessor: vi.fn(),
  registerPluginSettings: vi.fn(),
  registerResourceTableColumnsProcessor: (processor: (args: any) => any) => {
    registered.processor = processor;
  },
}));

vi.mock('./detail', () => ({ OpencostDetailSection: () => null }));
vi.mock('./settings', () => ({ Settings: () => null }));
vi.mock('./request', () => ({
  fetchOpencostData: vi.fn(async () => ({
    data: [{ pod: { totalCost: 7 } }],
  })),
}));
vi.mock('./utils', () => ({
  getDisplayCurrency: () => '$',
  getDisplayTimespan: () => '14d',
  getServiceDetails: async () => ['opencost', 'opencost:9003'],
  hasSchemaSettingsAPI: () => true,
  isEnabledInListView: () => true,
}));

describe('OpenCost table settings integration', () => {
  it('renders without using Redux context inside the useBetween shared hook', async () => {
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
});
