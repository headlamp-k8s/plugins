/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import '@testing-library/jest-dom/vitest';
import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import hostStore from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({
  value: undefined as unknown,
  missingSchema: false,
  applyDefaults: false,
  hidden: false,
  disabled: false,
  hiddenKeys: new Set<string>(),
  disabledKeys: new Set<string>(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    ApiProxy: { ...actual.ApiProxy, request: vi.fn() },
    K8s: { ...actual.K8s, useClustersConf: () => ({ production: {} }) },
    Settings: {
      get: () => admin.value,
      isHidden: (_plugin: string, key: string, ...nested: string[]) =>
        admin.hidden || admin.hiddenKeys.has([key, ...nested].join('.')),
      isDisabled: (_plugin: string, key: string, ...nested: string[]) =>
        admin.disabled || admin.disabledKeys.has([key, ...nested].join('.')),
      validateForPlugin: (_plugin: string, value: unknown) => {
        if (admin.missingSchema) {
          return {
            valid: false,
            errors: [
              {
                keyword: 'schema',
                message: 'Plugin "prometheus" does not declare headlamp.settingsSchema',
              },
            ],
          };
        }
        if (!admin.applyDefaults) return { valid: true, settings: value, errors: [] };
        const configs = value as Record<string, Record<string, unknown>>;
        return {
          valid: true,
          settings: Object.fromEntries(
            Object.entries(configs).map(([cluster, config]) => [
              cluster,
              {
                autoDetect: true,
                namespaceQueryParam: false,
                isMetricsEnabled: true,
                defaultTimespan: '24h',
                defaultResolution: 'medium',
                tinkerbellJob: 'tinkerbell',
                ...config,
              },
            ])
          ),
          errors: [],
        };
      },
    },
    useTranslation: () => ({
      t: (key: string) => key,
    }),
  };
});

import { type Conf, getEffectiveClusterConfig } from '../../util';
import { Settings } from './Settings';

afterEach(cleanup);

const savedConfig = {
  production: {
    isMetricsEnabled: true,
    autoDetect: false,
    address: 'user/prometheus:9090',
  },
};

function renderSettings(onDataChange = vi.fn(), data: Conf = savedConfig) {
  return render(
    <Provider store={hostStore}>
      <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
        <Settings data={data} onDataChange={onDataChange} />
      </ThemeProvider>
    </Provider>
  );
}

describe('Prometheus managed settings UI', () => {
  beforeEach(() => {
    admin.value = undefined;
    admin.missingSchema = false;
    admin.applyDefaults = false;
    admin.hidden = false;
    admin.disabled = false;
    admin.hiddenKeys.clear();
    admin.disabledKeys.clear();
  });

  it.each(['a', '\u{1F680}'])('keeps an overlong Tinkerbell job out of the draft (%s)', char => {
    const onDataChange = vi.fn();
    renderSettings(onDataChange);
    const input = screen.getByLabelText('Tinkerbell Scrape Job');
    const valid = char.repeat(255);
    fireEvent.change(input, { target: { value: valid } });
    expect(onDataChange.mock.calls.at(-1)?.[0].production.tinkerbellJob).toBe(valid);

    fireEvent.change(input, { target: { value: valid + char } });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/255 characters/)).toBeVisible();
    expect(onDataChange).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(onDataChange.mock.calls.at(-1)?.[0].production.tinkerbellJob).toBe('');
  });

  it.each([{ value: null }, { value: 42 }, { value: {} }, { value: ['old'] }])(
    'lets the user correct a non-text Tinkerbell job ($value)',
    ({ value }) => {
      admin.missingSchema = true;
      const onDataChange = vi.fn();
      const data = { production: { ...savedConfig.production, tinkerbellJob: value as never } };
      const view = renderSettings(onDataChange, data);
      const input = screen.getByLabelText('Tinkerbell Scrape Job');
      expect(input).toHaveValue('');
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText(/job must be text/i)).toBeVisible();
      expect(onDataChange).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { value: 'controller' } });
      const repaired = onDataChange.mock.calls.at(-1)?.[0];
      expect(repaired.production).toEqual({
        ...savedConfig.production,
        tinkerbellJob: 'controller',
      });
      view.unmount();
      renderSettings(onDataChange, repaired);
      expect(screen.getByLabelText('Tinkerbell Scrape Job')).toHaveValue('controller');
      expect(screen.queryByText(/job must be text/i)).toBeNull();
    }
  );

  it('removes only unsupported fields from the selected draft on explicit request', () => {
    admin.missingSchema = true;
    const supported = {
      ...savedConfig.production,
      subPath: 'custom',
      namespaceQueryParam: true,
      tinkerbellJob: '',
    };
    const other = { isMetricsEnabled: false, retired: 'other' };
    const data = { production: { ...supported, obsolete: true, oldSetting: 'old' }, other };
    const onDataChange = vi.fn();
    const view = renderSettings(onDataChange, data);
    expect(getEffectiveClusterConfig(data, 'production')).toBeNull();
    expect(onDataChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remove unsupported fields' }));
    const repaired = onDataChange.mock.calls.at(-1)?.[0];
    expect(repaired).toEqual({ production: supported, other });
    expect(getEffectiveClusterConfig(repaired, 'production')).toEqual(supported);
    expect(data.production.obsolete).toBe(true);

    view.unmount();
    renderSettings(onDataChange, repaired);
    expect(screen.queryByRole('button', { name: 'Remove unsupported fields' })).toBeNull();
    expect(screen.getByLabelText('Prometheus Service Address')).toHaveValue(supported.address);
  });

  it.each(['hidden', 'disabled'] as const)('does not offer a repair for a %s cluster', mode => {
    admin[mode] = true;
    const data = { production: { ...savedConfig.production, oldSetting: 'old' } };
    const onDataChange = vi.fn();
    renderSettings(onDataChange, data);
    expect(screen.queryByRole('button', { name: 'Remove unsupported fields' })).toBeNull();
    expect(onDataChange).not.toHaveBeenCalled();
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

  it('uses the managed namespace setting without saving it in the user draft', async () => {
    admin.value = { namespaceQueryParam: true };
    admin.disabledKeys.add('production.namespaceQueryParam');
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings
            data={{ production: { autoDetect: false, namespaceQueryParam: false } }}
            onDataChange={onDataChange}
          />
        </ThemeProvider>
      </Provider>
    );

    const toggle = await screen.findByLabelText('Send resource namespace');
    expect(toggle).toHaveProperty('checked', true);
    expect(toggle).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText('Auto detect'));
    expect(onDataChange).toHaveBeenCalledWith({ production: { autoDetect: true } });
  });

  it('omits the namespace switch when hidden by an administrator', async () => {
    admin.hiddenKeys.add('production.namespaceQueryParam');
    renderSettings();

    await screen.findByLabelText('Enable Metrics');
    expect(screen.queryByLabelText('Send resource namespace')).toBeNull();
  });

  it('shows absent managed boolean fields as disabled', async () => {
    admin.value = {};
    admin.disabledKeys.add('production.isMetricsEnabled');
    admin.disabledKeys.add('production.autoDetect');
    renderSettings();

    expect(await screen.findByLabelText('Enable Metrics')).toHaveProperty('checked', false);
    expect(screen.getByLabelText('Auto detect')).toHaveProperty('checked', false);
  });

  it('does not persist the discovery default when changing metrics visibility', () => {
    const onDataChange = vi.fn();
    renderSettings(onDataChange, { production: { isMetricsEnabled: false } });
    fireEvent.click(screen.getByLabelText('Enable Metrics'));
    expect(onDataChange).toHaveBeenCalledWith({ production: { isMetricsEnabled: true } });
  });

  it('keeps a manual address editable when no discovery preference was saved', () => {
    renderSettings(vi.fn(), {
      production: { isMetricsEnabled: true, address: 'user/prometheus:9090' },
    });
    expect(screen.getByLabelText('Auto detect')).not.toBeChecked();
    expect(screen.getByLabelText('Prometheus Service Address')).toBeEnabled();
  });

  it('tests a corrected manual address with discovery disabled in the saved draft', async () => {
    admin.missingSchema = true;
    vi.mocked(ApiProxy.request).mockResolvedValue({ status: 'success' });
    const onDataChange = vi.fn();
    const initialData = { production: { isMetricsEnabled: true, address: 'invalid' } };
    const view = renderSettings(onDataChange, initialData);

    fireEvent.change(screen.getByLabelText('Prometheus Service Address'), {
      target: { value: 'stats/chosen:9090' },
    });
    const repairedDraft = onDataChange.mock.calls.at(-1)?.[0];
    expect(repairedDraft.production).toMatchObject({
      address: 'stats/chosen:9090',
      autoDetect: false,
    });

    view.rerender(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={repairedDraft} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Test Connection' }));
    await waitFor(() =>
      expect(ApiProxy.request).toHaveBeenCalledWith(
        '/clusters/production/api/v1/namespaces/stats/services/chosen:9090/proxy/api/v1/query?query=1',
        { method: 'GET' }
      )
    );
    expect(await screen.findByText('Connection successful!')).toBeVisible();
  });

  it('does not save inferred discovery mode when initializing from an inherited endpoint', async () => {
    admin.applyDefaults = true;
    admin.value = { address: 'managed/prometheus:9090' };
    admin.disabledKeys.add('production.address');
    const onDataChange = vi.fn();

    renderSettings(onDataChange, {});

    await waitFor(() => expect(onDataChange).toHaveBeenCalled());
    const initializedDraft = onDataChange.mock.calls.at(-1)?.[0].production;
    expect(initializedDraft).not.toHaveProperty('autoDetect');
    expect(initializedDraft).not.toHaveProperty('address');
    expect(initializedDraft).toMatchObject({
      isMetricsEnabled: true,
      defaultTimespan: '24h',
      defaultResolution: 'medium',
    });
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

  it('displays managed values without storing them in a new draft when the schema is missing', async () => {
    admin.missingSchema = true;
    admin.value = { autoDetect: false, address: 'managed/prometheus:9090', defaultTimespan: '6h' };
    admin.disabledKeys.add('production.address');
    admin.hiddenKeys.add('production.defaultResolution');
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={{}} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );

    const address = await screen.findByLabelText('Prometheus Service Address');
    expect(address).toHaveProperty('disabled', true);
    expect(address).toHaveProperty('value', 'managed/prometheus:9090');
    expect(onDataChange).toHaveBeenCalledWith({
      production: {
        autoDetect: false,
        isMetricsEnabled: true,
        defaultTimespan: '6h',
        namespaceQueryParam: false,
        tinkerbellJob: 'tinkerbell',
      },
    });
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
