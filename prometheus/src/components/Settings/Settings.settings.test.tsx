/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import hostStore from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({
  value: undefined as unknown,
  hidden: false,
  disabled: false,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    K8s: { ...actual.K8s, useClustersConf: () => ({ production: {} }) },
    Settings: {
      get: () => admin.value,
      isHidden: () => admin.hidden,
      isDisabled: () => admin.disabled,
      validateForPlugin: (_plugin: string, value: unknown) => ({
        valid: true,
        settings: value,
        errors: [],
      }),
    },
    useTranslation: () => ({
      t: (key: string) => key,
    }),
  };
});

import { Settings } from './Settings';

function renderSettings() {
  return render(
    <Provider store={hostStore}>
      <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
        <Settings
          data={{
            production: {
              isMetricsEnabled: true,
              autoDetect: false,
              address: 'user/prometheus:9090',
            },
          }}
          onDataChange={vi.fn()}
        />
      </ThemeProvider>
    </Provider>
  );
}

describe('Prometheus managed settings UI', () => {
  beforeEach(() => {
    admin.value = undefined;
    admin.hidden = false;
    admin.disabled = false;
  });

  it('shows administrator values read-only', async () => {
    admin.disabled = true;
    admin.value = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
    };
    renderSettings();

    const address = await screen.findByRole('textbox', {
      name: 'Prometheus Service Address',
    });
    expect(address).toHaveProperty('value', 'managed/prometheus:9090');
    expect(address).toHaveProperty('disabled', true);
    expect(screen.getByRole('combobox', { name: 'Default Timespan' })).toHaveProperty(
      'textContent',
      '6 hours'
    );
    expect(screen.getByRole('combobox', { name: 'Default Resolution' })).toHaveProperty(
      'textContent',
      'High res.'
    );
  });

  it('omits hidden cluster configuration', async () => {
    admin.hidden = true;
    renderSettings();

    await screen.findByRole('combobox', { name: 'Select Cluster' });
    expect(screen.queryByRole('textbox', { name: 'Prometheus Service Address' })).toBeNull();
    expect(screen.queryByDisplayValue('user/prometheus:9090')).toBeNull();
  });

  it('does not save initialized defaults for hidden or disabled clusters', async () => {
    admin.hidden = true;
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={{}} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );

    await screen.findByRole('combobox', { name: 'Select Cluster' });
    expect(onDataChange).not.toHaveBeenCalled();
  });

  it('initializes an editable cluster from administrator defaults', async () => {
    admin.value = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
    };
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={{}} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );

    await waitFor(() =>
      expect(onDataChange).toHaveBeenCalledWith({
        production: admin.value,
      })
    );
  });

  it('preserves an editable administrator false metrics default', async () => {
    admin.value = {
      isMetricsEnabled: false,
      autoDetect: false,
      defaultTimespan: '24h',
      defaultResolution: 'medium',
    };
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={{}} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );

    await waitFor(() =>
      expect(onDataChange).toHaveBeenCalledWith({
        production: expect.objectContaining({ isMetricsEnabled: false }),
      })
    );
    expect(screen.getByLabelText('Enable Metrics')).toHaveProperty('checked', false);
  });

  it('keeps an unmanaged draft authoritative before save', async () => {
    const onDataChange = vi.fn();
    const initial = {
      production: {
        isMetricsEnabled: true,
        autoDetect: false,
        address: 'user/prometheus:9090',
      },
    };
    const view = render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={initial} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );

    const address = await screen.findByRole('textbox', {
      name: 'Prometheus Service Address',
    });
    fireEvent.change(address, { target: { value: 'draft/prometheus:9090' } });
    expect(onDataChange).toHaveBeenCalled();

    view.rerender(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={onDataChange.mock.calls.at(-1)?.[0]} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );
    expect(screen.getByRole('textbox', { name: 'Prometheus Service Address' })).toHaveProperty(
      'value',
      'draft/prometheus:9090'
    );
  });
});
