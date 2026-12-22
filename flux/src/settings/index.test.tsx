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

import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import hostStore from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SnackbarProvider } from 'notistack';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  areFluxManagedActionsAllowed,
  FluxSettings,
  getFluxOverviewShowFilter,
  getFluxOverviewSortFilter,
  type PluginConfig,
  store,
} from '.';

const longClusterName = 'production-cluster-with-an-unbroken-context-name-'.repeat(4);
const missingSchema = 'Plugin "@headlamp-k8s/flux" does not declare headlamp.settingsSchema';
const { admin, clusters } = vi.hoisted(() => ({
  clusters: { qa: {}, prod: {} } as Record<string, object>,
  admin: {
    values: {} as Record<string, unknown>,
    hidden: new Set<string>(),
    disabled: new Set<string>(),
    schemaError: null as string | null,
  },
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    K8s: { ...actual.K8s, useClustersConf: () => clusters },
    Settings: {
      get: (_plugin: string, key: string) => admin.values[key],
      isHidden: (_plugin: string, key: string, ...nested: string[]) =>
        admin.hidden.has([key, ...nested].join('.')),
      isDisabled: (_plugin: string, key: string, ...nested: string[]) =>
        admin.disabled.has([key, ...nested].join('.')),
      validateForPlugin: (_plugin: string, value: Record<string, unknown>) => {
        if (admin.schemaError) {
          return { valid: false, errors: [{ keyword: 'schema', message: admin.schemaError }] };
        }
        const validators: Record<string, (candidate: unknown) => boolean> = {
          linkHRelToKs: candidate => typeof candidate === 'boolean',
          overviewShowFilter: candidate => candidate === 'configured' || candidate === 'all',
          overviewSortFilter: candidate =>
            [
              'failed',
              'failed-asc',
              'total',
              'total-asc',
              'success',
              'success-asc',
              'alphabetical',
              'alphabetical-desc',
            ].includes(candidate as string),
          allowFluxManagedActions: candidate =>
            typeof candidate === 'object' &&
            candidate !== null &&
            !Array.isArray(candidate) &&
            Object.values(candidate).every(item => typeof item === 'boolean'),
        };
        return {
          valid: Object.entries(value).every(([key, candidate]) =>
            Boolean(validators[key]?.(candidate))
          ),
        };
      },
    },
    useTranslation: () => ({
      t: (key: string, options?: Record<string, string>) =>
        key.replace(/{{(\w+)}}/g, (_, name) => options?.[name] ?? ''),
    }),
  };
});

const theme = createMuiTheme({ name: 'light', base: 'light' });

function renderSettings() {
  return render(<FluxSettings />, {
    wrapper: ({ children }) => (
      <Provider store={hostStore}>
        <ThemeProvider theme={theme}>
          <SnackbarProvider>{children}</SnackbarProvider>
        </ThemeProvider>
      </Provider>
    ),
  });
}

function linkHRelSwitch() {
  return screen.getByLabelText('Link HelmReleases to Kustomizations instead of HelmRepositories');
}

function clusterSwitch(cluster: string) {
  return screen.getByLabelText(
    `Show edit, scale, delete and rollback actions on Flux-managed resources in ${cluster}`
  );
}

describe('areFluxManagedActionsAllowed', () => {
  beforeEach(() => {
    admin.values = {};
    admin.hidden.clear();
    admin.disabled.clear();
    admin.schemaError = null;
  });

  it('allows actions only in clusters that were opted in', () => {
    const config = { allowFluxManagedActions: { qa: true, prod: false } };

    expect(areFluxManagedActionsAllowed(config, 'qa')).toBe(true);
    expect(areFluxManagedActionsAllowed(config, 'prod')).toBe(false);
    expect(areFluxManagedActionsAllowed(config, 'new-cluster')).toBe(false);
  });

  it('hides actions when nothing is stored', () => {
    expect(areFluxManagedActionsAllowed(undefined, 'qa')).toBe(false);
    expect(areFluxManagedActionsAllowed({}, 'qa')).toBe(false);
  });

  it('never falls back to a user opt-in when an action setting is managed', () => {
    admin.hidden.add('allowFluxManagedActions');
    expect(areFluxManagedActionsAllowed({ allowFluxManagedActions: { qa: true } }, 'qa')).toBe(
      false
    );
  });

  it('uses an administrator action map instead of the user opt-in', () => {
    admin.values.allowFluxManagedActions = { qa: false };
    expect(areFluxManagedActionsAllowed({ allowFluxManagedActions: { qa: true } }, 'qa')).toBe(
      false
    );
  });

  it('uses built-in overview filters for managed-empty values', () => {
    admin.hidden.add('overviewShowFilter');
    admin.disabled.add('overviewSortFilter');
    expect(getFluxOverviewShowFilter({ overviewShowFilter: 'all' })).toBe('configured');
    expect(getFluxOverviewSortFilter({ overviewSortFilter: 'alphabetical' })).toBe('failed');
  });

  it('rejects invalid administrator and persisted values through the package schema', () => {
    admin.values.overviewShowFilter = 'malformed';
    expect(getFluxOverviewShowFilter({ overviewShowFilter: 'all' })).toBe('configured');

    admin.values = {};
    expect(getFluxOverviewSortFilter({ overviewSortFilter: 'not-a-sort-filter' })).toBe('failed');
    expect(
      areFluxManagedActionsAllowed({ allowFluxManagedActions: { qa: 'true' } as never }, 'qa')
    ).toBe(false);
  });

  it('enforces the manifest sort values when the host has no schema', () => {
    admin.schemaError = missingSchema;
    for (const value of [
      'failed',
      'failed-asc',
      'total',
      'total-asc',
      'success',
      'success-asc',
      'alphabetical',
      'alphabetical-desc',
    ]) {
      admin.values = {};
      expect(getFluxOverviewSortFilter({ overviewSortFilter: value })).toBe(value);
      admin.values.overviewSortFilter = value;
      expect(getFluxOverviewSortFilter({})).toBe(value);
    }

    for (const value of ['invalid', '', 'FAILED', null, 42, {}]) {
      admin.values = {};
      expect(getFluxOverviewSortFilter({ overviewSortFilter: value as never })).toBe('failed');
      admin.values.overviewSortFilter = value;
      expect(getFluxOverviewSortFilter({ overviewSortFilter: 'alphabetical' })).toBe('failed');
    }
  });

  it('requires a cluster map rather than an array when the host has no schema', () => {
    admin.schemaError = missingSchema;
    expect(areFluxManagedActionsAllowed({ allowFluxManagedActions: { '0': true } }, '0')).toBe(
      true
    );
    expect(areFluxManagedActionsAllowed({ allowFluxManagedActions: [true] as never }, '0')).toBe(
      false
    );

    admin.values.allowFluxManagedActions = [true];
    expect(areFluxManagedActionsAllowed({}, '0')).toBe(false);
  });

  it('does not allow host-rejected settings when the schema fails to compile', () => {
    admin.schemaError = 'Invalid plugin settings schema';
    expect(areFluxManagedActionsAllowed({ allowFluxManagedActions: { qa: true } }, 'qa')).toBe(
      false
    );

    admin.values.allowFluxManagedActions = { qa: true };
    expect(areFluxManagedActionsAllowed({}, 'qa')).toBe(false);
  });
});

describe('FluxSettings', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    admin.values = {};
    admin.hidden.clear();
    admin.disabled.clear();
    admin.schemaError = null;
    store.set({} as PluginConfig);
  });

  afterEach(() => {
    cleanup();
    delete clusters['0'];
    delete clusters[longClusterName];
    vi.useRealTimers();
  });

  it('allows unbroken cluster names to wrap and keeps their switches usable', () => {
    clusters[longClusterName] = {};
    renderSettings();

    const label = screen.getByText(longClusterName);
    expect(getComputedStyle(label).overflowWrap).toBe('anywhere');
    fireEvent.click(label);
    act(() => vi.advanceTimersByTime(100));

    expect(areFluxManagedActionsAllowed(store.get(), longClusterName)).toBe(true);
    expect(areFluxManagedActionsAllowed(store.get(), 'qa')).toBe(false);
    expect(areFluxManagedActionsAllowed(store.get(), 'prod')).toBe(false);
  });

  it('enables actions only in the cluster whose switch was turned on', () => {
    renderSettings();

    fireEvent.click(screen.getByText('qa'));
    act(() => vi.advanceTimersByTime(100));

    expect(areFluxManagedActionsAllowed(store.get(), 'qa')).toBe(true);
    expect(areFluxManagedActionsAllowed(store.get(), 'prod')).toBe(false);
  });

  it('does not turn a rejected array into cluster opt-ins when saving another switch', () => {
    admin.schemaError = missingSchema;
    clusters['0'] = {};
    store.set({ ...store.get(), allowFluxManagedActions: [true] as never });
    const view = renderSettings();
    expect(clusterSwitch('0')).toHaveProperty('checked', false);

    fireEvent.click(clusterSwitch('qa'));
    act(() => vi.advanceTimersByTime(100));
    view.unmount();
    renderSettings();

    expect(store.get().allowFluxManagedActions).toEqual({ qa: true });
    expect(clusterSwitch('0')).toHaveProperty('checked', false);
    expect(clusterSwitch('qa')).toHaveProperty('checked', true);
  });

  it.each([
    {
      reason: 'another entry is invalid',
      map: { qa: true, old: 'invalid' as never },
      error: missingSchema,
    },
    {
      reason: 'the schema fails to compile',
      map: { qa: true },
      error: 'Invalid plugin settings schema',
    },
  ])('rolls back the switch without replacing saved opt-ins when $reason', ({ map, error }) => {
    admin.schemaError = error;
    store.set({ ...store.get(), allowFluxManagedActions: map });
    const saved = store.get();
    renderSettings();

    fireEvent.click(clusterSwitch('prod'));
    act(() => vi.advanceTimersByTime(100));

    expect(store.get()).toBe(saved);
    expect(clusterSwitch('prod')).toHaveProperty('checked', false);
    expect(screen.getByText(/could not save flux settings/i)).toBeTruthy();
  });

  it('can repair the selected entry without discarding other opt-ins', () => {
    admin.schemaError = missingSchema;
    store.set({ ...store.get(), allowFluxManagedActions: { qa: true, prod: 'invalid' as never } });
    renderSettings();

    fireEvent.click(clusterSwitch('prod'));
    act(() => vi.advanceTimersByTime(100));

    expect(store.get().allowFluxManagedActions).toEqual({ qa: true, prod: true });
    expect(clusterSwitch('qa')).toHaveProperty('checked', true);
  });

  it('shows the latest effective value when a pending save is rejected', () => {
    admin.schemaError = missingSchema;
    store.set({ ...store.get(), allowFluxManagedActions: { old: 'invalid' as never } });
    const saved = store.get();
    const view = renderSettings();
    expect(clusterSwitch('qa')).toHaveProperty('checked', false);

    fireEvent.click(clusterSwitch('qa'));
    admin.values.allowFluxManagedActions = { qa: true };
    view.rerender(<FluxSettings />);
    act(() => vi.advanceTimersByTime(100));

    expect(store.get()).toBe(saved);
    expect(screen.getByText(/could not save flux settings/i)).toBeTruthy();
    expect(clusterSwitch('qa')).toHaveProperty('checked', true);
  });

  it('repairs multiple invalid entries without copying administrator values or losing boolean choices', () => {
    admin.schemaError = missingSchema;
    admin.values.allowFluxManagedActions = { prod: true };
    const map = { qa: true, offline: false, old: 'yes' as never, other: 1 as never };
    store.set({ ...store.get(), allowFluxManagedActions: map, linkHRelToKs: true });
    const view = renderSettings();

    expect(store.get().allowFluxManagedActions).toEqual(map);
    fireEvent.click(screen.getByRole('button', { name: 'Repair resource actions' }));

    expect(store.get()).toMatchObject({ linkHRelToKs: true });
    expect(store.get().allowFluxManagedActions).toEqual({ qa: true, offline: false });
    expect(screen.queryByRole('button', { name: 'Repair resource actions' })).toBeNull();
    admin.values = {};
    view.rerender(<FluxSettings />);
    expect(clusterSwitch('qa')).toHaveProperty('checked', true);
    expect(clusterSwitch('prod')).toHaveProperty('checked', false);
    fireEvent.click(clusterSwitch('prod'));
    act(() => vi.advanceTimersByTime(100));
    expect(store.get().allowFluxManagedActions).toEqual({ qa: true, offline: false, prod: true });
  });

  it.each([{ value: null }, { value: 'legacy' }, { value: 1 }, { value: [true] }])(
    'resets a legacy map ($value) only on request',
    ({ value }) => {
      store.set({ ...store.get(), allowFluxManagedActions: value as never });
      renderSettings();
      expect(store.get().allowFluxManagedActions).toEqual(value);

      fireEvent.click(screen.getByRole('button', { name: 'Repair resource actions' }));
      expect(store.get().allowFluxManagedActions).toEqual({});
      fireEvent.click(clusterSwitch('qa'));
      act(() => vi.advanceTimersByTime(100));
      expect(store.get().allowFluxManagedActions).toEqual({ qa: true });
    }
  );

  it('preserves the original map on failed repair and does not offer repair for a locked map', () => {
    admin.schemaError = 'Invalid plugin settings schema';
    store.set({ ...store.get(), allowFluxManagedActions: { qa: true, old: 'yes' as never } });
    const saved = store.get();
    const view = renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Repair resource actions' }));
    expect(screen.getByText(/could not save flux settings/i)).toBeTruthy();
    expect(store.get()).toBe(saved);
    admin.disabled.add('allowFluxManagedActions');
    view.rerender(<FluxSettings />);
    expect(screen.queryByRole('button', { name: 'Repair resource actions' })).toBeNull();
  });

  it('keeps both settings when switches are toggled within the save delay', () => {
    renderSettings();

    fireEvent.click(linkHRelSwitch());
    act(() => vi.advanceTimersByTime(50));
    fireEvent.click(clusterSwitch('qa'));
    act(() => vi.advanceTimersByTime(100));

    expect(store.get()).toMatchObject({
      linkHRelToKs: true,
      allowFluxManagedActions: { qa: true },
    });
  });

  it('keeps every cluster when cluster switches are toggled within the save delay', () => {
    renderSettings();

    fireEvent.click(clusterSwitch('qa'));
    act(() => vi.advanceTimersByTime(50));
    fireEvent.click(clusterSwitch('prod'));
    act(() => vi.advanceTimersByTime(100));

    expect(store.get()?.allowFluxManagedActions).toEqual({
      qa: true,
      prod: true,
    });
  });

  it('does not copy other clusters effective or admin action settings into user ConfigStore when saving one cluster', () => {
    admin.values.allowFluxManagedActions = { qa: true };
    renderSettings();

    fireEvent.click(clusterSwitch('prod'));
    act(() => vi.advanceTimersByTime(100));

    expect(store.get()?.allowFluxManagedActions).toEqual({
      prod: true,
    });
    expect(areFluxManagedActionsAllowed(store.get(), 'qa')).toBe(true);
    admin.values.allowFluxManagedActions = { qa: false };
    expect(areFluxManagedActionsAllowed(store.get(), 'qa')).toBe(false);
  });

  it('debounces repeated changes to the same switch', () => {
    renderSettings();

    fireEvent.click(linkHRelSwitch());
    act(() => vi.advanceTimersByTime(50));
    fireEvent.click(linkHRelSwitch());
    act(() => vi.advanceTimersByTime(100));

    expect(store.get()?.linkHRelToKs).toBe(false);
  });

  it('links each cluster switch to the warning', () => {
    renderSettings();

    for (const cluster of ['qa', 'prod']) {
      const warningId = clusterSwitch(cluster).getAttribute('aria-describedby');

      expect(warningId).toBeTruthy();
      expect(document.getElementById(warningId!)?.textContent).toContain(
        'Intended for testing in non-production clusters.'
      );
    }
  });

  it('uses section headings below the plugin page title', () => {
    renderSettings();

    expect(screen.getByRole('heading', { name: 'Map settings', level: 2 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Resource actions', level: 2 })).toBeTruthy();
  });

  it('hides and disables administrator-managed controls', () => {
    admin.hidden.add('linkHRelToKs');
    admin.disabled.add('allowFluxManagedActions');
    renderSettings();

    expect(
      screen.queryByLabelText('Link HelmReleases to Kustomizations instead of HelmRepositories')
    ).toBeNull();
    for (const cluster of ['qa', 'prod']) {
      expect((clusterSwitch(cluster) as HTMLInputElement).disabled).toBe(true);
    }
  });

  it('enforces policy for an individual cluster action', () => {
    admin.hidden.add('allowFluxManagedActions.qa');
    admin.disabled.add('allowFluxManagedActions.prod');
    renderSettings();

    expect(
      screen.queryByLabelText(
        'Show edit, scale, delete and rollback actions on Flux-managed resources in qa'
      )
    ).toBeNull();
    expect((clusterSwitch('prod') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('prod'));
    act(() => vi.advanceTimersByTime(100));
    expect(store.get()?.allowFluxManagedActions?.prod).not.toBe(true);
  });

  it('synchronizes an enabled switch when the effective value changes', () => {
    const view = renderSettings();
    expect((linkHRelSwitch() as HTMLInputElement).checked).toBe(false);

    admin.values.linkHRelToKs = true;
    view.rerender(<FluxSettings />);
    expect((linkHRelSwitch() as HTMLInputElement).checked).toBe(true);
  });

  it('renders no setting sections when all groups are hidden', () => {
    admin.hidden.add('linkHRelToKs');
    admin.hidden.add('allowFluxManagedActions');
    renderSettings();

    expect(screen.queryByRole('heading', { name: 'Map settings' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Resource actions' })).toBeNull();
  });
});

describe('Flux settings schema', () => {
  const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
    ?.settingsSchema;

  it('declares existing defaults and the cluster-action map', () => {
    expect(schema).toMatchObject({
      additionalProperties: false,
      properties: {
        linkHRelToKs: { default: false },
        overviewShowFilter: { default: 'configured' },
        overviewSortFilter: { default: 'failed' },
        allowFluxManagedActions: { default: {} },
      },
    });
  });

  it('declares strict filters and boolean action values', () => {
    expect(schema.properties.overviewShowFilter).toHaveProperty('enum');
    expect(schema.properties.allowFluxManagedActions.additionalProperties).toMatchObject({
      type: 'boolean',
    });
  });
});
