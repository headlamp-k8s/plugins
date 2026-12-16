/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import hostStore from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({
  value: undefined as unknown,
  hidden: false,
  disabled: false,
  hiddenKeys: new Set<string>(),
  disabledKeys: new Set<string>(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    K8s: { ...actual.K8s, useClustersConf: () => ({ production: {} }) },
    Settings: {
      get: () => admin.value,
      isHidden: (_plugin: string, key: string, ...nested: string[]) =>
        admin.hidden || admin.hiddenKeys.has([key, ...nested].join('.')),
      isDisabled: (_plugin: string, key: string, ...nested: string[]) =>
        admin.disabled || admin.disabledKeys.has([key, ...nested].join('.')),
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

afterEach(cleanup);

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
    admin.hiddenKeys.clear();
    admin.disabledKeys.clear();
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

  it('shows absent managed boolean fields as disabled', async () => {
    admin.value = {};
    admin.disabledKeys.add('production.isMetricsEnabled');
    admin.disabledKeys.add('production.autoDetect');
    renderSettings();

    expect(await screen.findByLabelText('Enable Metrics')).toHaveProperty('checked', false);
    expect(screen.getByLabelText('Auto detect')).toHaveProperty('checked', false);
  });

  it('omits hidden cluster configuration', async () => {
    admin.hidden = true;
    renderSettings();

    await screen.findByRole('combobox', { name: 'Select Cluster' });
    expect(screen.queryByRole('textbox', { name: 'Prometheus Service Address' })).toBeNull();
    expect(screen.queryByDisplayValue('user/prometheus:9090')).toBeNull();
  });

  it('locks only a field-managed address without replacing it in saved drafts', async () => {
    admin.value = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
    };
    admin.disabledKeys.add('production.address');
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings
            data={{
              production: {
                isMetricsEnabled: true,
                autoDetect: false,
                address: 'user/prometheus:9090',
                subPath: 'old',
              },
            }}
            onDataChange={onDataChange}
          />
        </ThemeProvider>
      </Provider>
    );

    const address = await screen.findByRole('textbox', {
      name: 'Prometheus Service Address',
    });
    expect(address).toHaveProperty('value', 'managed/prometheus:9090');
    expect(address).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Prometheus Service Subpath' }), {
      target: { value: 'new' },
    });
    expect(onDataChange).toHaveBeenCalledWith({
      production: expect.not.objectContaining({ address: expect.anything() }),
    });
    expect(onDataChange.mock.calls.at(-1)?.[0].production.subPath).toBe('new');
  });

  it('hides a field-managed address while leaving other fields visible', async () => {
    admin.hiddenKeys.add('production.address');
    renderSettings();

    await screen.findByRole('combobox', { name: 'Select Cluster' });
    expect(screen.queryByRole('textbox', { name: 'Prometheus Service Address' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Prometheus Service Subpath' })).toBeTruthy();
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

  it('does not save administrator defaults for an editable cluster', async () => {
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

    expect(
      await screen.findByRole('textbox', { name: 'Prometheus Service Address' })
    ).toHaveProperty('value', 'managed/prometheus:9090');
    expect(onDataChange).not.toHaveBeenCalled();
  });

  it('shows an editable administrator false metrics default without saving it', async () => {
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
      expect(screen.getByLabelText('Enable Metrics')).toHaveProperty('checked', false)
    );
    expect(onDataChange).not.toHaveBeenCalled();
  });

  it('saves only the changed field, not administrator defaults', async () => {
    admin.value = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
    };
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={{}} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );

    fireEvent.change(await screen.findByRole('textbox', { name: 'Prometheus Service Subpath' }), {
      target: { value: 'prometheus' },
    });
    expect(onDataChange).toHaveBeenCalledTimes(1);
    expect(onDataChange).toHaveBeenCalledWith({ production: { subPath: 'prometheus' } });
  });

  it.each([
    ['-user/prometheus:9090', true],
    ['monitoring/prometheus-', true],
    ['monitoring/prometheus.svc:9090', false],
  ])('checks the address %s with the package schema pattern', async (value, invalid) => {
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings
            data={{ production: { autoDetect: false, address: value } }}
            onDataChange={vi.fn()}
          />
        </ThemeProvider>
      </Provider>
    );

    await screen.findByRole('textbox', { name: 'Prometheus Service Address' });
    expect(screen.queryByText('Invalid format. Use: namespace/service-name:port') !== null).toBe(
      invalid
    );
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
