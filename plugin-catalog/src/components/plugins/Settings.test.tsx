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

import '../../index';
import store from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCatalogMode } from '../../aks';
import { configStore } from '../../config';
import { Settings } from './Settings';

const { adminState, registerPluginSettings } = vi.hoisted(() => ({
  adminState: {
    effective: {} as Record<string, unknown>,
    hidden: new Set<string>(),
    disabled: new Set<string>(),
  },
  registerPluginSettings: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async () => {
  const { ConfigStore } = await vi.importActual<
    typeof import('@kinvolk/headlamp-plugin/lib/plugin/configStore')
  >('@kinvolk/headlamp-plugin/lib/plugin/configStore');
  return {
    ConfigStore,
    Headlamp: { isRunningAsApp: () => false },
    registerPluginSettings,
    Utils: { getCluster: () => null },
    Settings: {
      get: (_plugin: string, key: string) => adminState.effective[key],
      isHidden: (_plugin: string, key: string) => adminState.hidden.has(key),
      isDisabled: (_plugin: string, key: string) => adminState.disabled.has(key),
      validateForPlugin: (_plugin: string, value: Record<string, unknown>) => ({
        valid: Object.values(value).every(candidate => typeof candidate === 'boolean'),
      }),
    },
    useTranslation: () => ({ t: (key: string) => key }),
  };
});

vi.mock('./List', () => ({ PluginList: () => null }));
vi.mock('./Detail', () => ({ PluginDetail: () => null }));
vi.mock('../../aks', () => ({ useCatalogMode: vi.fn(() => 'headlamp') }));

const registerPluginSettingsCalls = [...registerPluginSettings.mock.calls];

function renderSettings() {
  return render(
    <Provider store={store}>
      <Settings />
    </Provider>
  );
}

describe('Plugin Catalog settings', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    adminState.effective = {};
    adminState.hidden.clear();
    adminState.disabled.clear();
    configStore.set({});
    vi.mocked(useCatalogMode).mockReturnValue('headlamp');
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('defaults both filters on without saving defaults on mount', () => {
    renderSettings();

    expect(screen.getByRole('checkbox', { name: 'Display only official plugins' })).toHaveProperty(
      'checked',
      true
    );
    expect(screen.getByRole('checkbox', { name: 'Display only verified plugins' })).toHaveProperty(
      'checked',
      true
    );
    expect(configStore.get()).toEqual({});
  });

  it.each([
    [
      'Display only official plugins',
      'displayOnlyOfficialPlugins',
      'Show only official packages from Artifact Hub.',
    ],
    [
      'Display only verified plugins',
      'displayOnlyVerifiedPlugins',
      'Show only packages from verified publishers on Artifact Hub.',
    ],
  ] as const)(
    'immediately persists %s without replacing other settings',
    (label, key, description) => {
      const initial = {
        displayOnlyOfficialPlugins: true,
        displayOnlyVerifiedPlugins: true,
        anotherSetting: 'preserved',
      };
      configStore.set(initial);
      const { unmount } = renderSettings();

      expect(screen.getByRole('checkbox', { name: label, description })).toHaveProperty(
        'checked',
        true
      );
      fireEvent.click(screen.getByText(label));
      expect(configStore.get()).toEqual({ ...initial, [key]: false });

      vi.runOnlyPendingTimers();
      expect(
        JSON.parse(localStorage.getItem('pluginConfigs')!)['@headlamp-k8s/plugin-catalog']
      ).toEqual({ ...initial, [key]: false });

      unmount();
      renderSettings();
      expect(screen.getByRole('checkbox', { name: label })).toHaveProperty('checked', false);
      fireEvent.click(screen.getByRole('checkbox', { name: label }));
      expect(configStore.get()).toEqual(initial);
    }
  );

  it('registers settings without the host Save/Cancel footer', () => {
    expect(registerPluginSettingsCalls).toEqual([['@headlamp-k8s/plugin-catalog', Settings]]);
  });

  it('preserves both modes preferences when AKS is enabled and disabled', () => {
    const initial = {
      displayOnlyOfficialPlugins: false,
      displayOnlyVerifiedPlugins: true,
      displayOnlyAksOptimizedPlugins: false,
    };
    configStore.set(initial);
    vi.mocked(useCatalogMode).mockReturnValue('aks');
    const { rerender } = renderSettings();
    expect(screen.queryByRole('checkbox', { name: 'Display only official plugins' })).toBeNull();
    expect(
      screen.getByRole('checkbox', { name: 'Display only AKS optimized Plugins' })
    ).toHaveProperty('checked', false);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(configStore.get()).toEqual({ ...initial, displayOnlyAksOptimizedPlugins: true });

    vi.mocked(useCatalogMode).mockReturnValue('headlamp');
    rerender(
      <Provider store={store}>
        <Settings />
      </Provider>
    );
    expect(
      screen.queryByRole('checkbox', { name: 'Display only AKS optimized Plugins' })
    ).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Display only official plugins' })).toHaveProperty(
      'checked',
      false
    );
    expect(screen.getByRole('checkbox', { name: 'Display only verified plugins' })).toHaveProperty(
      'checked',
      true
    );

    vi.mocked(useCatalogMode).mockReturnValue('aks');
    rerender(
      <Provider store={store}>
        <Settings />
      </Provider>
    );
    expect(screen.getByRole('checkbox')).toHaveProperty('checked', true);
  });

  it('defaults the AKS filter on without writing preferences', () => {
    vi.mocked(useCatalogMode).mockReturnValue('aks');
    renderSettings();
    expect(screen.getByRole('checkbox')).toHaveProperty('checked', true);
    expect(configStore.get()).toEqual({});
  });

  it('honors effective administrator values and display modes', () => {
    adminState.effective.displayOnlyOfficialPlugins = false;
    adminState.hidden.add('displayOnlyVerifiedPlugins');
    adminState.disabled.add('displayOnlyOfficialPlugins');

    renderSettings();

    const official = screen.getByRole('checkbox', { name: 'Display only official plugins' });
    expect((official as HTMLInputElement).checked).toBe(false);
    expect((official as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('checkbox', { name: 'Display only verified plugins' })).toBeNull();
  });
});
