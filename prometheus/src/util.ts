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
import { KarpenterDisruptionChart } from './components/Chart/KarpenterDisruptionChart/KarpenterDisruptionChart';
import { NodeClaimCreationChart } from './components/Chart/KarpenterNodeClaimCreationChart/KarpenterNodeClaimCreationChart';
import { KarpenterNodeClaimsProvisionChart } from './components/Chart/KarpenterNodeClaimProvisionChart/KarpenterNodeClaimProvisionChart';
import { KarpenterNodePoolResourceChart } from './components/Chart/KarpenterNodePoolResourceChart/KarpenterNodePoolResourceChart';
import { KarpenterPendingPods } from './components/Chart/KarpenterPendingPods/KarpenterPendingPods';
import { getKnativeEventingTarget } from './components/Chart/KnativeEventingChart/eventingTarget';
import { getTinkerbellController } from './components/Config/tinkerbellChart/tinkerbellQueries';
import { isPrometheusInstalled, KubernetesType } from './request';

export const PLUGIN_NAME = 'prometheus';

/**
 * ClusterData type represents the configuration data for a cluster.
 * @property {boolean} autoDetect - Whether to auto-detect Prometheus metrics.
 * @property {boolean} isMetricsEnabled - Whether metrics are enabled for the cluster.
 * @property {string} address - The address of the Prometheus service.
 * @property {string} defaultTimespan - The default timespan for metrics.
 * @property {string} defaultResolution - The default resolution for metrics.
 */
export type ClusterData = {
  autoDetect?: boolean;
  isMetricsEnabled?: boolean;
  address?: string;
  subPath?: string;
  defaultTimespan?: string;
  defaultResolution?: string;
  /** Exact scrape job label for the selected Tinkerbell installation. */
  tinkerbellJob?: string;
};

/**
 * Conf type represents the configuration data for the prometheus plugin.
 * @property {[cluster: string]: ClusterData} - The configuration data for each cluster.
 */
export type Conf = {
  [cluster: string]: ClusterData;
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

/** Whether this Headlamp version provides the schema-aware plugin settings API. */
export function hasPluginSettingsAPI(): boolean {
  return settingsAPI !== undefined;
}

/** Prometheus service address, kept in sync with the address pattern in package.json. */
const ADDRESS_PATTERN = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?\/[a-z0-9]([-a-z0-9.]*[a-z0-9])?:[0-9]+$/;

/** Returns whether a non-empty address has the namespace/service-name:port format. */
export function isValidAddress(address: string): boolean {
  return ADDRESS_PATTERN.test(address);
}

const CLUSTER_FIELDS: Array<keyof ClusterData> = [
  'isMetricsEnabled',
  'autoDetect',
  'address',
  'subPath',
  'defaultTimespan',
  'defaultResolution',
  'tinkerbellJob',
];
const SUBPATH_PATTERN =
  /^\/?(?:(?:[A-Za-z0-9._~-]{3,}|[A-Za-z0-9_~-][A-Za-z0-9._~-]|\.[A-Za-z0-9_~-]|[A-Za-z0-9._~-])(?:\/(?:[A-Za-z0-9._~-]{3,}|[A-Za-z0-9_~-][A-Za-z0-9._~-]|\.[A-Za-z0-9_~-]|[A-Za-z0-9._~-]))*)?\/?$/;

export function isValidSubPath(subPath: string): boolean {
  return SUBPATH_PATTERN.test(subPath);
}

const validateSettings = (
  value: Record<string, unknown>,
  cluster: string,
  applyDefaults = true
): ClusterData | null => {
  if (settingsAPI?.validateForPlugin) {
    const result = settingsAPI.validateForPlugin<Conf>(PLUGIN_NAME, value);
    if (!result.valid) return null;
    return applyDefaults
      ? result.settings[cluster] ?? null
      : (value[cluster] as ClusterData | undefined) ?? null;
  }
  const config = Object.values(value)[0] as ClusterData | undefined;
  if (!config || typeof config !== 'object') return null;
  if (config.autoDetect !== undefined && typeof config.autoDetect !== 'boolean') return null;
  if (config.isMetricsEnabled !== undefined && typeof config.isMetricsEnabled !== 'boolean')
    return null;
  if (
    config.address !== undefined &&
    (typeof config.address !== 'string' ||
      (config.address !== '' && !isValidAddress(config.address)))
  )
    return null;
  if (
    config.subPath !== undefined &&
    (typeof config.subPath !== 'string' || !isValidSubPath(config.subPath))
  )
    return null;
  if (
    config.defaultTimespan !== undefined &&
    ![
      '10m',
      '30m',
      '1h',
      '3h',
      '6h',
      '12h',
      '24h',
      '48h',
      'today',
      'yesterday',
      'week',
      'lastweek',
      '7d',
      '14d',
    ].includes(config.defaultTimespan)
  )
    return null;
  if (
    config.defaultResolution !== undefined &&
    !['low', 'medium', 'high', '10s', '30s', '1m', '5m', '15m', '1h'].includes(
      config.defaultResolution
    )
  )
    return null;
  return config;
};

/**
 * Validates each known field on its own, so one invalid value does not discard the
 * valid values next to it. Returns the accepted input fields and the validated config.
 */
function validateFieldsIndividually(
  value: Record<string, unknown>,
  cluster: string
): { accepted: Record<string, unknown>; config: ClusterData | null } {
  const accepted: Record<string, unknown> = {};
  for (const field of CLUSTER_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) continue;
    if (validateSettings({ [cluster]: { [field]: value[field] } }, cluster, false)) {
      accepted[field] = value[field];
    }
  }
  return { accepted, config: validateSettings({ [cluster]: accepted }, cluster) };
}

const configStore = new HeadlampPlugin.ConfigStore<Conf>(PLUGIN_NAME);
const useStoredConfig = configStore.useConfig();

function isManaged(cluster: string, field?: keyof ClusterData): boolean {
  return (
    settingsAPI?.isHidden(PLUGIN_NAME, cluster) === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, cluster) === true ||
    (field !== undefined &&
      (settingsAPI?.isHidden(PLUGIN_NAME, cluster, field) === true ||
        settingsAPI?.isDisabled(PLUGIN_NAME, cluster, field) === true))
  );
}

/** Resolve one cluster without allowing a managed missing value to use stale user state. */
export function getEffectiveClusterConfig(
  config: Conf | undefined,
  cluster: string
): ClusterData | null {
  if (!cluster) return null;
  const effective = settingsAPI?.get(PLUGIN_NAME, cluster, cluster);
  let normalizedEffective =
    effective === undefined ? null : validateSettings({ [cluster]: effective }, cluster);
  let effectiveInput = effective;
  if (
    !normalizedEffective &&
    effective &&
    typeof effective === 'object' &&
    !Array.isArray(effective)
  ) {
    const { accepted, config } = validateFieldsIndividually(
      effective as Record<string, unknown>,
      cluster
    );
    normalizedEffective = config;
    effectiveInput = accepted;
  }
  if (normalizedEffective) {
    if (effectiveInput && typeof effectiveInput === 'object' && !Array.isArray(effectiveInput)) {
      const fields = Object.keys(normalizedEffective) as Array<keyof ClusterData>;
      for (const field of fields) {
        const isPresent = Object.prototype.hasOwnProperty.call(
          effectiveInput as Record<string, unknown>,
          field
        );
        if (!isPresent && isManaged(cluster, field)) {
          delete normalizedEffective[field];
        }
      }
    }
    return normalizedEffective;
  }
  if (effective !== undefined || isManaged(cluster)) return null;
  const stored = config?.[cluster];
  if (stored === undefined) return null;
  const normalizedStored = validateSettings({ [cluster]: stored }, cluster, false);
  if (!normalizedStored) return null;
  const result = { ...normalizedStored };
  for (const field of Object.keys(result) as Array<keyof ClusterData>) {
    if (isManaged(cluster, field)) {
      delete result[field];
    }
  }
  return result;
}

export function isPrometheusClusterHidden(cluster: string): boolean {
  return isManagedByField(cluster, undefined, 'hidden');
}

export function isPrometheusClusterDisabled(cluster: string): boolean {
  return isManagedByField(cluster, undefined, 'disabled');
}

function isManagedByField(
  cluster: string,
  field: keyof ClusterData | undefined,
  policy: 'hidden' | 'disabled'
): boolean {
  if (!cluster) return false;
  const check = policy === 'hidden' ? settingsAPI?.isHidden : settingsAPI?.isDisabled;
  return (
    check?.(PLUGIN_NAME, cluster) === true ||
    (field !== undefined && check?.(PLUGIN_NAME, cluster, field) === true)
  );
}

export function isPrometheusSettingHidden(cluster: string, field: keyof ClusterData): boolean {
  return isManagedByField(cluster, field, 'hidden');
}

export function isPrometheusSettingDisabled(cluster: string, field: keyof ClusterData): boolean {
  return isManagedByField(cluster, field, 'disabled');
}

configStore.useConfig = () => {
  return function useEffectivePrometheusConfig(): Conf {
    const config = useStoredConfig();
    const adminSettings = useSelector((state: any) => state.adminSettings);
    const clusters = HeadlampPlugin.K8s.useClustersConf() || {};
    const activeCluster = HeadlampPlugin.Utils.getCluster();
    const configuredClusterNames = Object.keys(clusters).sort().join('\0');
    const clusterNames = useMemo(
      () =>
        Array.from(
          new Set([...Object.keys(config ?? {}), ...configuredClusterNames.split('\0')])
        ).filter(Boolean),
      [config, configuredClusterNames]
    );
    return useMemo(() => {
      const result = { ...(config ?? {}) };
      const resolvableClusters = activeCluster
        ? Array.from(new Set([...clusterNames, activeCluster]))
        : clusterNames;
      for (const cluster of resolvableClusters) {
        const effective = getEffectiveClusterConfig(config, cluster);
        if (effective) result[cluster] = effective;
        else delete result[cluster];
      }
      return result;
    }, [activeCluster, adminSettings, clusterNames, config]);
  };
};

/**
 * getConfigStore returns the config store for the prometheus plugin.
 * @returns {ConfigStore<Conf>} The config store.
 */
export function getConfigStore(): HeadlampPlugin.ConfigStore<Conf> {
  return configStore;
}

/**
 * getClusterConfig returns the configuration for a specific cluster.
 * @param {string} cluster - The name of the cluster.
 * @returns {ClusterData | null} The configuration for the cluster, or null if not found.
 */
function getClusterConfig(cluster: string): ClusterData | null {
  return getEffectiveClusterConfig(configStore.get(), cluster);
}

/**
 * Writes isMetricsEnabled onto the user's own stored cluster entry. Effective values
 * (administrator defaults, hidden or disabled fields) are not copied into user storage,
 * so later administrator default changes still apply.
 */
function setStoredMetricsEnabled(cluster: string, isMetricsEnabled: boolean) {
  const store = getConfigStore();
  const config = store.get() || {};
  const stored = config[cluster];
  // Without the settings API there are no schema defaults, so keep the old auto-detect seed.
  const clusterConfig: ClusterData = stored
    ? { ...stored }
    : settingsAPI
    ? {}
    : { autoDetect: true };
  for (const field of Object.keys(clusterConfig) as Array<keyof ClusterData>) {
    if (isManaged(cluster, field)) {
      delete clusterConfig[field];
    }
  }
  store.update({
    ...config,
    [cluster]: {
      ...clusterConfig,
      isMetricsEnabled,
    },
  });
}

/**
 * enableMetrics enables metrics for a specific cluster.
 * @param {string} cluster - The name of the cluster.
 */
export function enableMetrics(cluster: string) {
  if (
    isPrometheusClusterHidden(cluster) ||
    isPrometheusClusterDisabled(cluster) ||
    isPrometheusSettingHidden(cluster, 'isMetricsEnabled') ||
    isPrometheusSettingDisabled(cluster, 'isMetricsEnabled')
  )
    return;
  setStoredMetricsEnabled(cluster, true);
}

/**
 * disableMetrics disables metrics for a specific cluster.
 * @param {string} cluster - The name of the cluster.
 */
export function disableMetrics(cluster: string) {
  if (
    isPrometheusClusterHidden(cluster) ||
    isPrometheusClusterDisabled(cluster) ||
    isPrometheusSettingHidden(cluster, 'isMetricsEnabled') ||
    isPrometheusSettingDisabled(cluster, 'isMetricsEnabled')
  )
    return;
  setStoredMetricsEnabled(cluster, false);
}

/**
 * getPrometheusPrefix returns the prefix for the Prometheus metrics.
 * @param {string} cluster - The name of the cluster.
 * @returns {Promise<string | null>} The prefix for the Prometheus metrics, or null if not found.
 */
export async function getPrometheusPrefix(cluster: string): Promise<string | null> {
  // check if cluster has autoDetect enabled
  // if so return the prometheus pod address
  const clusterData = getClusterConfig(cluster);
  if (clusterData?.autoDetect) {
    const prometheusEndpoint = await isPrometheusInstalled(cluster);
    if (prometheusEndpoint.type === KubernetesType.none) {
      return null;
    }
    const prometheusPortStr = prometheusEndpoint.port ? `:${prometheusEndpoint.port}` : '';
    return `${prometheusEndpoint.namespace}/${prometheusEndpoint.type}/${prometheusEndpoint.name}${prometheusPortStr}`;
  }

  if (clusterData?.address) {
    const [namespace, service] = clusterData?.address.split('/');
    return `${namespace}/services/${service}`;
  }
  return null;
}

/**
 * getPrometheusSubPath returns the subpath for the Prometheus metrics.
 * @param {string} cluster - The name of the cluster.
 * @returns {string | null} The subpath for the Prometheus metrics, or null if not found.
 */
export function getPrometheusSubPath(cluster: string): string | null {
  const clusterData = getClusterConfig(cluster);
  return !clusterData?.subPath || clusterData.subPath === '' ? null : clusterData.subPath;
}

/**
 * getPrometheusInterval returns the default timespan for the Prometheus metrics.
 * @param {string} cluster - The name of the cluster.
 * @returns {string} The default timespan for the Prometheus metrics.
 */
export function getPrometheusInterval(cluster: string): string {
  const clusterData = getClusterConfig(cluster);
  return clusterData?.defaultTimespan ?? '24h';
}

/**
 * getPrometheusResolution returns the default resolution for the Prometheus metrics.
 * @param {string} cluster - The name of the cluster.
 * @returns {string} The default resolution for the Prometheus metrics.
 */
export function getPrometheusResolution(cluster: string): string {
  const clusterData = getClusterConfig(cluster);
  return clusterData?.defaultResolution ?? 'medium';
}

type ResourceIdentity = {
  kind?: string;
  apiVersion?: string;
  jsonData?: {
    kind?: string;
    apiVersion?: string;
  };
};

function getResourceKind(resource?: ResourceIdentity): string | undefined {
  return resource?.jsonData?.kind ?? resource?.kind;
}

function getResourceApiVersion(resource?: ResourceIdentity): string | undefined {
  return resource?.jsonData?.apiVersion ?? resource?.apiVersion;
}

const resourceApiVersionRules: Record<string, RegExp> = {
  Job: /^batch\/v1$/,
  Queue: /^scheduling\.volcano\.sh\/v1beta1$/,
  Application: /^argoproj\.io\/v1alpha1$/,
  ClusterQueue: /^kueue\.x-k8s\.io\/v1beta[12]$/,
  Cluster: /^cluster\.x-k8s\.io\//,
  Machine: /^cluster\.x-k8s\.io\//,
  MachineDeployment: /^cluster\.x-k8s\.io\//,
  MachineSet: /^cluster\.x-k8s\.io\//,
  MachinePool: /^cluster\.x-k8s\.io\//,
  KubeadmControlPlane: /^controlplane\.cluster\.x-k8s\.io\//,
  Service: /^serving\.knative\.dev\/v1$/,
  Revision: /^serving\.knative\.dev\/v1$/,
};

/**
 * Returns whether a resource is the Argo CD Application CRD that exposes the
 * Application-specific Prometheus metrics. This is deliberately separate from
 * the chart allowlist: the chart UI is added by the follow-up feature.
 */
export function isArgoCDApplication(resource?: ResourceIdentity): boolean {
  return (
    getResourceKind(resource) === 'Application' &&
    getResourceApiVersion(resource) === 'argoproj.io/v1alpha1'
  );
}

export function supportsPrometheusMetrics(resource?: ResourceIdentity): boolean {
  if (getTinkerbellController(resource) || getKnativeEventingTarget(resource)) {
    return true;
  }
  const kind = getResourceKind(resource);

  if (!kind || !ChartEnabledKinds.includes(kind)) {
    return false;
  }
  const apiVersionPattern = resourceApiVersionRules[kind];
  if (apiVersionPattern) {
    const apiVersion = getResourceApiVersion(resource);
    if (!apiVersion || !apiVersionPattern.test(apiVersion)) {
      return false;
    }
  }
  return true;
}

const ChartEnabledKinds = [
  'Pod',
  'Deployment',
  'StatefulSet',
  'DaemonSet',
  'ReplicaSet',
  'Job',
  'CronJob',
  'PersistentVolumeClaim',
  'ScaledObject',
  'ScaledJob',
  'NodePool',
  'NodeClaim',
  'Kafka',
  'Service',
  'Revision',
  'Queue',
  'Application',
  'ClusterQueue',
  'Cluster',
  'MachineDeployment',
  'MachineSet',
  'Machine',
  'MachinePool',
  'KubeadmControlPlane',
];

/**
 * Escapes a value for a Prometheus label matcher, so that a backslash, quote or line break in it
 * cannot end the quoted string early.
 *
 * @param value - The label value.
 * @returns The value, ready to put between double quotes in PromQL.
 */
export function escapePrometheusLabelValue(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

/**
 * Creates a formatter function that formats timestamps based on the given interval.
 * The formatter maintains state to avoid rendering duplicate timestamps.
 *
 * @param {string} interval - The time interval to format for (e.g. '10m', '1h', '24h', 'week')
 * @returns {function(number): string} A formatter function that takes a timestamp and returns a formatted string
 *
 * @example
 * const formatter = createTickTimestampFormatter('24h');
 * formatter(1698321684); // Returns "10:30"
 * formatter(1698321744); // Returns "" (if same formatted time as previous)
 *
 * Formats:
 * - For intervals <= 48h: "HH:MM" (e.g. "14:30")
 * - For today/yesterday: "HH:00" (e.g. "14:00")
 * - For week/lastweek/7d/14d: "M/D" (e.g. "10/26")
 */
export function createTickTimestampFormatter(interval: string) {
  let prevRenderedTimestamp = null;

  return function (timestamp) {
    const date = new Date(timestamp * 1000);
    let format: string;

    // Determine format based on interval
    switch (interval) {
      case '10m':
      case '30m':
      case '1h':
      case '3h':
      case '6h':
      case '12h':
      case '24h':
      case '48h':
        format = `${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}`;
        break;
      case 'today':
      case 'yesterday':
        format = `${date.getHours()}:00`;
        break;
      case 'week':
      case 'lastweek':
      case '7d':
      case '14d':
        format = `${date.getMonth() + 1}/${date.getDate()}`;
        break;
      default:
        format = `${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}`;
    }

    // Check if the current timestamp is different from the previously rendered one
    const shouldRenderDate = format !== prevRenderedTimestamp;

    // Update the previous timestamp
    prevRenderedTimestamp = format;

    return shouldRenderDate ? format : '';
  };
}

export type PrometheusValue = [number, string];
export type PrometheusResult = {
  metric?: Record<string, string>;
  values: PrometheusValue[];
};
export type PrometheusResponse = {
  data?: {
    result?: PrometheusResult[];
  };
};
export type ChartDataPoint = { timestamp: number; y: number | null };

/**
 * Extracts chart data from a Prometheus time series result.
 * @param {PrometheusValue[]} values - The values array from a Prometheus result item.
 * @returns {ChartDataPoint[]} - Parsed array of { timestamp, y } objects.
 */
function extractChartData(values: PrometheusValue[] = []): ChartDataPoint[] {
  return values.map(([timestamp, value]) => {
    const num = Number(value);
    return {
      timestamp,
      y: isNaN(num) ? null : num,
    };
  });
}

/**
 * Processes the first time series in a Prometheus response into chart data.
 * @param {PrometheusResponse} response - The raw Prometheus response.
 * @returns {ChartDataPoint[]} - Parsed chart data for the first series.
 */
export function dataProcessor(response: PrometheusResponse): ChartDataPoint[] {
  const values = response?.data?.result?.[0]?.values;
  return extractChartData(values);
}

/**
 * Creates a data processor for a selected time series index in the Prometheus response.
 * @param {number} selectedIndex - Index of the desired series to process.
 * @returns {(response: PrometheusResponse) => ChartDataPoint[]} - Data processor function for that index.
 */
export function createDataProcessor(
  selectedIndex: number
): (response: PrometheusResponse) => ChartDataPoint[] {
  return function (response: PrometheusResponse): ChartDataPoint[] {
    const values = response?.data?.result?.[selectedIndex]?.values;
    return extractChartData(values);
  };
}

/**
 * Formats a number of bytes into a human-readable string with appropriate units.
 * @param {number} bytes - The number of bytes to format
 * @returns {string} A formatted string with the bytes value and appropriate unit (B, KB, MB, GB, or TB)
 * @example
 * formatBytes(1024) // Returns "1.00KB"
 * formatBytes(1234567) // Returns "1.18MB"
 */
export function formatBytes(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = bytes === 0 ? 0 : Math.floor(Math.log(bytes) / Math.log(1024));
  return (bytes / Math.pow(1024, i)).toFixed(2) + units[i];
}

// Number of seconds in a day (24h)
const DAY_IN_SECONDS = 86400;

// Time intervals mapped to seconds
const TIME_INTERVALS: Record<string, number> = {
  '1m': 60,
  '10m': 600,
  '30m': 1800,
  '1h': 3600,
  '3h': 10800,
  '6h': 21600,
  '12h': 43200,
  '24h': DAY_IN_SECONDS,
  '48h': 2 * DAY_IN_SECONDS,
  '7d': 7 * DAY_IN_SECONDS,
  '14d': 14 * DAY_IN_SECONDS,
};

// Fixed step sizes in seconds
const FIXED_STEPS: Record<string, number> = {
  '10s': 10,
  '30s': 30,
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
};

// Resolution factors for dynamic calculation
const RESOLUTION_FACTORS: Record<string, number> = {
  low: 100,
  medium: 250,
  high: 750,
};

/**
 * Calculates the time range and step size based on the given interval and resolution.
 * @param {string} interval - The time interval (e.g., '10m', '1h', '24h', 'week').
 * @param {string} resolution - The resolution level or fixed interval (e.g., 'low', 'medium', 'high', '10s', '1m', '1h').
 * @returns {Object} An object containing the 'from' timestamp, 'to' timestamp, and 'step' in seconds.
 */
export function getTimeRangeAndStepSize(
  interval: string,
  resolution: string
): { from: number; to: number; step: number } {
  const now = Math.floor(Date.now() / 1000);

  // Calculate time range
  let from: number;
  let to: number = now;

  switch (interval) {
    case 'today':
      from = now - (now % DAY_IN_SECONDS);
      break;
    case 'yesterday':
      from = now - (now % DAY_IN_SECONDS) - DAY_IN_SECONDS;
      to = now - (now % DAY_IN_SECONDS);
      break;
    case 'week':
      from = now - 7 * DAY_IN_SECONDS;
      break;
    case 'lastweek':
      from = now - 14 * DAY_IN_SECONDS;
      to = now - 7 * DAY_IN_SECONDS;
      break;
    default: {
      const duration = TIME_INTERVALS[interval] || 600; // Default to 10 minutes interval
      from = now - duration;
      break;
    }
  }

  // Calculate step size
  let step: number;

  if (resolution in FIXED_STEPS) {
    step = FIXED_STEPS[resolution];
  } else {
    const rangeMs = (to - from) * 1000;
    const factor = RESOLUTION_FACTORS[resolution] || RESOLUTION_FACTORS.medium; // Default to medium resolution
    step = Math.max(Math.floor(rangeMs / factor / 1000), 1);
  }

  return { from, to, step };
}

export const getNodePoolChartConfigs = (name: string) => [
  {
    key: 'usage',
    label: 'Resource Usage',
    icon: 'mdi:chart-bar',
    queries: {
      usageQuery: `karpenter_nodepools_usage{nodepool='${name}'}`,
      limitQuery: `karpenter_nodepools_limit{nodepool='${name}'}`,
    },
    component: KarpenterNodePoolResourceChart,
  },
  {
    key: 'nodes',
    label: 'Allowed Disruptions',
    icon: 'mdi:chip',
    queries: {
      activeNodesQuery: `karpenter_nodepools_allowed_disruptions{nodepool='${name}'}`,
    },
    component: KarpenterDisruptionChart,
  },
  {
    key: 'pending-pods',
    label: 'Pending Pods',
    icon: 'mdi:clock-outline',
    queries: {
      pendingPodsQuery: `sum(karpenter_pods_state{phase='Pending'}) by (reason)`,
    },
    component: KarpenterPendingPods,
  },
];

export const getNodeClaimChartConfigs = (name: string, nodepool?: string) => [
  {
    key: 'creation-rate',
    label: 'Creation Rate',
    icon: 'mdi:chart-line-variant',
    queries: {
      nodeClaimCreationQuery: `sum(rate(karpenter_nodeclaims_created_total{nodepool="${
        nodepool || 'all'
      }"}[5m]))`,
    },
    component: NodeClaimCreationChart,
  },
  {
    key: 'provisioning-duration',
    label: 'Provisioning Duration',
    icon: 'mdi:clock-time-four',
    queries: {
      provisioningDurationQuery: `avg(rate(operator_nodeclaim_status_condition_transition_seconds_sum[5m])) / 
avg(rate(operator_nodeclaim_status_condition_transition_seconds_count[5m]))`,
    },
    component: KarpenterNodeClaimsProvisionChart,
  },
];
