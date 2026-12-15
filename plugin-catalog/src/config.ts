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

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import { useSelector } from 'react-redux';

export const PLUGIN_NAME = '@headlamp-k8s/plugin-catalog';

export interface PluginCatalogConfig {
  displayOnlyOfficialPlugins?: boolean;
  displayOnlyVerifiedPlugins?: boolean;
  displayOnlyAksOptimizedPlugins?: boolean;
}

type PluginSettingsAPI = {
  get(pluginName: string, key: string, clusterName?: string): unknown;
  isHidden(pluginName: string, key: string): boolean;
  isDisabled(pluginName: string, key: string): boolean;
  validateForPlugin?<T>(
    pluginName: string,
    value: unknown
  ):
    | { valid: true; settings: T; errors: [] }
    | { valid: false; settings?: unknown; errors: unknown[] };
};

function getSettingsAPI(): PluginSettingsAPI | undefined {
  try {
    const api = (HeadlampPlugin as typeof HeadlampPlugin & { Settings?: PluginSettingsAPI })
      .Settings;
    return api && typeof api.get === 'function' ? api : undefined;
  } catch {
    return undefined;
  }
}

const settingsAPI = getSettingsAPI();
const validateSettings = (value: Record<string, unknown>) =>
  settingsAPI?.validateForPlugin
    ? settingsAPI.validateForPlugin(PLUGIN_NAME, value).valid === true
    : Object.values(value).every(candidate => typeof candidate === 'boolean');

export const configStore = new HeadlampPlugin.ConfigStore<PluginCatalogConfig>(PLUGIN_NAME);
const useStoredConfig = configStore.useConfig();

/** Resolve effective values for all filters while preserving optional legacy storage. */
export function getEffectivePluginCatalogConfig(
  stored = configStore.get(),
  clusterName?: string
): PluginCatalogConfig {
  const cluster = clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined;
  const result = { ...stored };
  for (const key of Object.keys({
    displayOnlyOfficialPlugins: true,
    displayOnlyVerifiedPlugins: true,
    displayOnlyAksOptimizedPlugins: true,
  }) as Array<keyof PluginCatalogConfig>) {
    const effective = settingsAPI?.get(PLUGIN_NAME, key, cluster);
    const candidate = effective === undefined ? result[key] : effective;
    if (typeof effective === 'boolean' && validateSettings({ [key]: effective })) {
      result[key] = Boolean(effective);
    } else if (
      effective !== undefined ||
      isPluginCatalogSettingHidden(key) ||
      isPluginCatalogSettingDisabled(key)
    ) {
      delete result[key];
    } else if (typeof candidate !== 'boolean' || !validateSettings({ [key]: candidate })) {
      delete result[key];
    }
  }
  return result;
}

export function isPluginCatalogSettingHidden(key: keyof PluginCatalogConfig): boolean {
  return settingsAPI?.isHidden(PLUGIN_NAME, key) === true;
}

export function isPluginCatalogSettingDisabled(key: keyof PluginCatalogConfig): boolean {
  return settingsAPI?.isDisabled(PLUGIN_NAME, key) === true;
}

/** React subscription to both user settings and administrator settings updates. */
export function usePluginCatalogConfig(): PluginCatalogConfig {
  const stored = useStoredConfig();
  useSelector((state: any) => state.adminSettings);
  return getEffectivePluginCatalogConfig(stored);
}
