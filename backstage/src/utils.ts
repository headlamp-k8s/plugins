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

import { ConfigStore } from '@kinvolk/headlamp-plugin/lib';

/**
 * ClusterLevelConf represents the configuration for a single cluster.
 * @typedef {Object} ClusterLevelConf
 * @property {string} backstageUrl - The URL for the Backstage instance associated with this cluster.
 */
type ClusterLevelConf = {
  backstageUrl: string;
};

/**
 * Config represents the configuration for the backstage plugin.
 * @typedef {Object} Config
 * @property {ClusterLevelConf} [cluster] - The configuration for a specific cluster, where the key is the cluster name.
 */
type Config = {
  [cluster: string]: ClusterLevelConf;
};

/**
 * Returns a ConfigStore instance for the backstage plugin.
 * @returns {ConfigStore<Config>} A ConfigStore instance for managing the backstage plugin configuration.
 */
export function getConfigStore(): ConfigStore<Config> {
  return new ConfigStore<Config>('@headlamp-k8s/backstage');
}

/**
 * Retrieves the configuration for a specific cluster.
 * @param {string} cluster - The name of the cluster.
 * @returns {ClusterLevelConf | null} The configuration for the specified cluster, or null if not found.
 */
export function getClusterConfig(cluster: string): ClusterLevelConf | null {
  const configStore = getConfigStore();
  const conf = configStore.get();
  if (!conf) {
    return null;
  }
  return conf[cluster] || null;
}

/**
 * Returns whether `url` is a valid http(s) base URL for a Backstage instance.
 */
export function isValidBackstageBaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
