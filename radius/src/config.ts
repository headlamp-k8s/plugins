/*
 * Copyright 2025 The Headlamp Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import { DEFAULT_UCP_API_VERSION, PLUGIN_NAME } from './constants';

/**
 * Interface for plugin settings stored in localStorage
 */
export interface RadiusPluginSettings {
  ucpApiVersion?: string;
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
const legacySettingsKey = `plugin.settings.${PLUGIN_NAME}`;

/** True when the host can generate the package-declared settings form. */
export function hasSchemaSettingsAPI(): boolean {
  return typeof settingsAPI?.validateForPlugin === 'function';
}

/** Return only syntactically safe Radius API-version values. */
export function isValidUCPApiVersion(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (settingsAPI?.validateForPlugin
      ? settingsAPI.validateForPlugin(PLUGIN_NAME, { ucpApiVersion: value }).valid === true
      : /^[0-9]{4}-[0-9]{2}-[0-9]{2}(?:-[A-Za-z0-9.-]+)?$/.test(value))
  );
}

function getStoredConfig(): RadiusPluginSettings | undefined {
  try {
    return new HeadlampPlugin.ConfigStore<RadiusPluginSettings>(PLUGIN_NAME).get();
  } catch {
    return undefined;
  }
}

function migrateLegacyConfig(): RadiusPluginSettings | undefined {
  try {
    const settingsJson = localStorage.getItem(legacySettingsKey);
    if (!settingsJson) {
      return undefined;
    }
    const settings: RadiusPluginSettings = JSON.parse(settingsJson);
    if (!isValidUCPApiVersion(settings.ucpApiVersion)) {
      return undefined;
    }
    if (hasSchemaSettingsAPI()) {
      new HeadlampPlugin.ConfigStore<RadiusPluginSettings>(PLUGIN_NAME).set({
        ucpApiVersion: settings.ucpApiVersion,
      });
      localStorage.removeItem(legacySettingsKey);
    }
    return settings;
  } catch (error) {
    console.warn('Failed to migrate Radius plugin settings, using the default API version:', error);
    return undefined;
  }
}

/**
 * Get the configured UCP API version from plugin settings
 * Falls back to the default version if not configured
 *
 * @returns The UCP API version string
 */
export function getUCPApiVersion(): string {
  const activeCluster = HeadlampPlugin.Utils.getCluster() ?? undefined;
  const effective = settingsAPI?.get(PLUGIN_NAME, 'ucpApiVersion', activeCluster);
  if (isValidUCPApiVersion(effective)) {
    return effective;
  }
  if (
    effective !== undefined ||
    settingsAPI?.isHidden(PLUGIN_NAME, 'ucpApiVersion') === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, 'ucpApiVersion') === true
  ) {
    return DEFAULT_UCP_API_VERSION;
  }

  const current = getStoredConfig()?.ucpApiVersion;
  if (isValidUCPApiVersion(current)) {
    return current;
  }

  const legacy = migrateLegacyConfig();
  if (isValidUCPApiVersion(legacy?.ucpApiVersion)) {
    return legacy.ucpApiVersion;
  }

  return DEFAULT_UCP_API_VERSION;
}
