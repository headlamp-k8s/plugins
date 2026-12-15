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
import { useMemo } from 'react';
import { useSelector } from 'react-redux';

/** Exact package name used to resolve layered Headlamp settings. */
export const PLUGIN_NAME = '@headlamp-k8s/velero';
/** Default namespace where Velero Schedule and Backup CRs are expected. */
export const DEFAULT_VELERO_NAMESPACE = 'velero';

/** Plugin settings persisted in Headlamp (Settings → Plugins → Velero). */
export interface VeleroPluginConfig {
  veleroNamespace?: string;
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

/** True when the host supports schema-generated settings. */
export function hasSchemaSettingsAPI(): boolean {
  return typeof settingsAPI?.validateForPlugin === 'function';
}

/** Create the legacy per-user settings store for compatibility with older hosts. */
export function getConfigStore(): HeadlampPlugin.ConfigStore<VeleroPluginConfig> {
  return new HeadlampPlugin.ConfigStore<VeleroPluginConfig>(PLUGIN_NAME);
}

/** Test whether a value can safely be used as a Kubernetes namespace path segment. */
export function isValidVeleroNamespace(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (settingsAPI?.validateForPlugin
      ? settingsAPI.validateForPlugin(PLUGIN_NAME, { veleroNamespace: value }).valid === true
      : value.length <= 63 && /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(value))
  );
}

/** Resolve and validate a namespace from plugin config. */
export function getVeleroNamespace(config?: VeleroPluginConfig): string {
  const namespace = config?.veleroNamespace?.trim();
  return isValidVeleroNamespace(namespace) ? namespace : DEFAULT_VELERO_NAMESPACE;
}

/** Resolve the effective administrator, cluster, or user namespace. */
export function getEffectiveVeleroNamespace(
  config?: VeleroPluginConfig,
  clusterName?: string
): string {
  const effective = settingsAPI?.get(PLUGIN_NAME, 'veleroNamespace', clusterName);
  const managed =
    settingsAPI?.isHidden(PLUGIN_NAME, 'veleroNamespace') === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, 'veleroNamespace') === true;
  const candidate = effective === undefined && !managed ? config?.veleroNamespace : effective;
  return getVeleroNamespace(
    typeof candidate === 'string' ? { veleroNamespace: candidate } : undefined
  );
}

export type VeleroNamespaceRequest = {
  cluster: string;
  namespaces: string[];
};

export type VeleroNamespaceListOptions = {
  cluster?: string;
  clusters?: string[];
  namespace?: string | string[];
  refetchInterval?: number;
  requests?: VeleroNamespaceRequest[];
};

/** Build exact cluster/namespace query pairs for cluster-specific settings. */
export function getVeleroNamespaceRequests(
  config: VeleroPluginConfig | undefined,
  clusters: string[]
): VeleroNamespaceRequest[] {
  return clusters.map(cluster => ({
    cluster,
    namespaces: [getEffectiveVeleroNamespace(config, cluster)],
  }));
}

/** Keep request-pair support compatible with toolkit versions whose types predate it. */
export function getVeleroNamespaceListOptions(
  requests: VeleroNamespaceRequest[]
): VeleroNamespaceListOptions {
  if (hasSchemaSettingsAPI()) {
    return { requests };
  }
  const fallback = requests[0];
  return {
    namespace: fallback?.namespaces[0],
    clusters: requests.map(request => request.cluster),
  };
}

/** Resolve one exact namespace request for each selected Headlamp cluster. */
export function useVeleroNamespaceRequests(): VeleroNamespaceRequest[] {
  const selectedClusters = HeadlampPlugin.K8s.useSelectedClusters();
  const configuredClusters = HeadlampPlugin.K8s.useClustersConf() ?? {};
  const activeCluster = HeadlampPlugin.K8s.useCluster();
  const configStore = getConfigStore();
  const usePluginConfig = configStore.useConfig();
  const config = usePluginConfig();
  const adminSettings = useSelector((state: any) => state.adminSettings);
  const clusterKey =
    selectedClusters.length > 0
      ? selectedClusters.slice().sort().join('\0')
      : activeCluster
      ? activeCluster
      : Object.keys(configuredClusters).sort().join('\0');

  return useMemo(() => {
    const clusters = clusterKey.split('\0').filter(Boolean);
    return getVeleroNamespaceRequests(config, clusters);
  }, [adminSettings, clusterKey, config]);
}

/** React hook returning the configured Velero namespace for the current Headlamp session. */
export function useVeleroNamespace(): string {
  const cluster = HeadlampPlugin.K8s.useCluster();
  const configStore = getConfigStore();
  const usePluginConfig = configStore.useConfig();
  const config = usePluginConfig();
  useSelector((state: any) => state.adminSettings);

  return getEffectiveVeleroNamespace(config, cluster ?? undefined);
}
