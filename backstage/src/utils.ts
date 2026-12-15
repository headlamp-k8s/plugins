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

export const PLUGIN_NAME = '@headlamp-k8s/backstage';
/**
 * ClusterLevelConf represents the configuration for a single cluster.
 * @typedef {Object} ClusterLevelConf
 * @property {string} backstageUrl - The URL for the Backstage instance associated with this cluster.
 */
export type ClusterLevelConf = {
  backstageUrl?: string;
};

/**
 * Config represents the configuration for the backstage plugin.
 * @typedef {Object} Config
 * @property {ClusterLevelConf} [cluster] - The configuration for a specific cluster, where the key is the cluster name.
 */
export type Config = {
  [cluster: string]: ClusterLevelConf;
};

type PluginSettingsAPI = {
  get(pluginName: string, key: string, clusterName?: string): unknown;
  isHidden(pluginName: string, key: string, ...nestedKeys: string[]): boolean;
  isDisabled(pluginName: string, key: string, ...nestedKeys: string[]): boolean;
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
function isParseableBackstageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

const validateSettings = (value: Record<string, unknown>) => {
  const entries = Object.values(value);
  if (
    entries.length !== 1 ||
    typeof entries[0] !== 'object' ||
    entries[0] === null ||
    !isParseableBackstageUrl((entries[0] as ClusterLevelConf).backstageUrl)
  ) {
    return false;
  }
  if (settingsAPI?.validateForPlugin) {
    return settingsAPI.validateForPlugin(PLUGIN_NAME, value).valid === true;
  }
  const config = entries[0] as ClusterLevelConf;
  if (Object.keys(config).some(key => key !== 'backstageUrl')) return false;
  return true;
};

/**
 * Returns a ConfigStore instance for the backstage plugin.
 * @returns {ConfigStore<Config>} A ConfigStore instance for managing the backstage plugin configuration.
 */
export function getConfigStore(): HeadlampPlugin.ConfigStore<Config> {
  return new HeadlampPlugin.ConfigStore<Config>(PLUGIN_NAME);
}

/** Resolve one cluster's effective administrator or user Backstage URL. */
export function resolveClusterConfig(
  config: Config | undefined,
  cluster: string
): ClusterLevelConf | null {
  const effective = settingsAPI?.get(PLUGIN_NAME, cluster, cluster);
  const managed =
    isClusterSettingHidden(cluster) ||
    isClusterSettingDisabled(cluster) ||
    settingsAPI?.isHidden(PLUGIN_NAME, cluster, 'backstageUrl') === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, cluster, 'backstageUrl') === true;
  const candidate =
    effective && typeof effective === 'object'
      ? (effective as Partial<ClusterLevelConf>)
      : effective !== undefined || managed
      ? undefined
      : config?.[cluster];
  if (!candidate || !validateSettings({ [cluster]: candidate })) {
    return null;
  }
  return { backstageUrl: candidate.backstageUrl! };
}

export function isClusterSettingHidden(cluster: string): boolean {
  return (
    !!cluster &&
    (settingsAPI?.isHidden(PLUGIN_NAME, cluster) === true ||
      settingsAPI?.isHidden(PLUGIN_NAME, cluster, 'backstageUrl') === true)
  );
}

export function isClusterSettingDisabled(cluster: string): boolean {
  return (
    !!cluster &&
    (settingsAPI?.isDisabled(PLUGIN_NAME, cluster) === true ||
      settingsAPI?.isDisabled(PLUGIN_NAME, cluster, 'backstageUrl') === true)
  );
}

/**
 * Retrieves the configuration for a specific cluster.
 * @param {string} cluster - The name of the cluster.
 * @returns {ClusterLevelConf | null} The configuration for the specified cluster, or null if not found.
 */
export function getClusterConfig(cluster: string): ClusterLevelConf | null {
  return resolveClusterConfig(getConfigStore().get(), cluster);
}

/**
 * Returns whether `url` is a valid http(s) base URL for a Backstage instance.
 */
export function isValidBackstageBaseUrl(url: string): boolean {
  return (
    typeof url === 'string' &&
    validateSettings({
      runtimeValidationCluster: {
        backstageUrl: url,
      },
    })
  );
}
