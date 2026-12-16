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
import { isOpenCostInstalled } from './request';

/** Exact package name used to resolve layered Headlamp settings. */
export const PLUGIN_NAME = '@headlamp-k8s/opencost';

type Conf = {
  isEnabledInListView: boolean;
  namespace: string;
  serviceURL: string;
  defaultTimespan: string;
  displayCurrency: string;
};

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
const validationCache = new Map<string, boolean>();
const validateSettings = (value: Record<string, unknown>) => {
  const cacheKey = JSON.stringify(value);
  const cached = validationCache.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }
  let valid: boolean;
  if (settingsAPI?.validateForPlugin) {
    valid = settingsAPI.validateForPlugin(PLUGIN_NAME, value).valid === true;
  } else {
    valid = Object.entries(value).every(([key, candidate]) => {
      if (key === 'isEnabledInListView') return typeof candidate === 'boolean';
      if (key === 'namespace') {
        return (
          typeof candidate === 'string' &&
          candidate.length <= 63 &&
          /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(candidate)
        );
      }
      if (key === 'serviceURL') {
        return (
          typeof candidate === 'string' &&
          candidate.length <= 79 &&
          /^[a-z0-9]([-a-z0-9.]*[a-z0-9])?(?::[a-z0-9]([-a-z0-9]*[a-z0-9])?)?$/.test(candidate)
        );
      }
      if (key === 'defaultTimespan') {
        return ['today', 'yesterday', '24h', '48h', 'week', 'lastweek', '7d', '14d'].includes(
          candidate as string
        );
      }
      return key === 'displayCurrency' && typeof candidate === 'string' && candidate.length <= 16;
    });
  }
  validationCache.set(cacheKey, valid);
  return valid;
};

/** True when the host supports schema-generated settings. */
export function hasSchemaSettingsAPI(): boolean {
  return typeof settingsAPI?.validateForPlugin === 'function';
}

/** Create the legacy per-user settings store for compatibility with older hosts. */
export function getConfigStore(): HeadlampPlugin.ConfigStore<Conf> {
  return new HeadlampPlugin.ConfigStore<Conf>(PLUGIN_NAME);
}

function getEffectiveSetting<K extends keyof Conf>(
  key: K,
  clusterName?: string
): Conf[K] | undefined {
  const activeCluster = clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined;
  const effective = settingsAPI?.get(PLUGIN_NAME, key, activeCluster);
  if (effective !== undefined && isValidSetting(key, effective)) {
    return effective as Conf[K];
  }
  if (effective !== undefined) {
    return undefined;
  }
  if (
    settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, key) === true
  ) {
    return undefined;
  }
  const stored = getConfigStore().get()?.[key];
  return isValidSetting(key, stored) ? stored : undefined;
}

function isValidSetting<K extends keyof Conf>(key: K, value: unknown): value is Conf[K] {
  return value !== undefined && validateSettings({ [key]: value });
}

/** Test whether a namespace is safe to interpolate into the Kubernetes API path. */
export function isValidNamespace(value: unknown): value is string {
  return isValidSetting('namespace', value);
}

/** Test whether a service reference is safe to interpolate into the Kubernetes API path. */
export function isValidServiceReference(value: unknown): value is string {
  return isValidSetting('serviceURL', value);
}

/** Resolve the service namespace and reference, using cluster discovery when unconfigured. */
export async function getServiceDetails(clusterName?: string): Promise<[string, string]> {
  const namespace = getEffectiveSetting('namespace', clusterName);
  const serviceURL = getEffectiveSetting('serviceURL', clusterName);

  if (isValidNamespace(namespace) && isValidServiceReference(serviceURL)) {
    return [namespace, serviceURL];
  }

  const [installed, name, discoveredNamespace] = await isOpenCostInstalled(clusterName);
  if (installed) {
    return [discoveredNamespace, name];
  }
  return ['', ''];
}

/** Return the effective currency, preserving the legacy user-setting fallback. */
export function getDisplayCurrency(clusterName?: string): string {
  const value = getEffectiveSetting('displayCurrency', clusterName);
  return value ?? '$';
}

/** Return an allowed effective timespan, falling back to the legacy default. */
export function getDisplayTimespan(clusterName?: string): string {
  return getEffectiveSetting('defaultTimespan', clusterName) ?? '14d';
}

/** Return whether cost columns are enabled, including administrator overrides. */
export function isEnabledInListView(clusterName?: string): boolean {
  return getEffectiveSetting('isEnabledInListView', clusterName) ?? true;
}
