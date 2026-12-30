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
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { useSnackbar } from 'notistack';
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
    | { valid: false; settings?: unknown; errors: { keyword: string; message?: string }[] };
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
const SUBPATH_PATTERN =
  /^\/?(?:(?:[A-Za-z0-9._~-]{3,}|[A-Za-z0-9_~-][A-Za-z0-9._~-]|\.[A-Za-z0-9_~-]|[A-Za-z0-9._~-])(?:\/(?:[A-Za-z0-9._~-]{3,}|[A-Za-z0-9_~-][A-Za-z0-9._~-]|\.[A-Za-z0-9_~-]|[A-Za-z0-9._~-]))*)?\/?$/;

export function isValidSubPath(subPath: string): boolean {
  return SUBPATH_PATTERN.test(subPath);
}

export function isValidTinkerbellJob(job: unknown): job is string {
  return typeof job === 'string' && Array.from(job).length <= 255;
}

function isClusterObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidClusterConfig(config: unknown): config is ClusterData {
  if (!isClusterObject(config)) return false;
  return Object.entries(config).every(([key, candidate]) => {
    switch (key) {
      case 'autoDetect':
      case 'isMetricsEnabled':
        return candidate === undefined || typeof candidate === 'boolean';
      case 'address':
        return (
          candidate === undefined ||
          (typeof candidate === 'string' &&
            (candidate === '' ||
              /^[a-z0-9]([-a-z0-9]*[a-z0-9])?\/[a-z0-9]([-a-z0-9.]*[a-z0-9])?:[0-9]+$/.test(
                candidate
              )))
        );
      case 'subPath':
        return (
          candidate === undefined || (typeof candidate === 'string' && isValidSubPath(candidate))
        );
      case 'defaultTimespan':
        return (
          candidate === undefined ||
          (typeof candidate === 'string' &&
            [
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
            ].includes(candidate))
        );
      case 'defaultResolution':
        return (
          candidate === undefined ||
          (typeof candidate === 'string' &&
            ['low', 'medium', 'high', '10s', '30s', '1m', '5m', '15m', '1h'].includes(candidate))
        );
      case 'tinkerbellJob':
        return candidate === undefined || isValidTinkerbellJob(candidate);
      default:
        return false;
    }
  });
}

const validateSettings = (
  value: Record<string, unknown>,
  cluster: string,
  applyDefaults = true
): ClusterData | null => {
  if (settingsAPI?.validateForPlugin) {
    const result = settingsAPI.validateForPlugin<Conf>(PLUGIN_NAME, value);
    const error =
      Array.isArray(result.errors) && result.errors.length === 1 ? result.errors[0] : undefined;
    const missingSchema =
      !result.valid &&
      error?.keyword === 'schema' &&
      error.message === `Plugin "${PLUGIN_NAME}" does not declare headlamp.settingsSchema`;
    if (!missingSchema) {
      if (!result.valid) return null;
      return applyDefaults
        ? result.settings[cluster] ?? null
        : (value[cluster] as ClusterData | undefined) ?? null;
    }
  }
  const config = value[cluster];
  if (!isValidClusterConfig(config)) return null;
  if (!applyDefaults) return config;
  return {
    ...config,
    autoDetect: config.autoDetect ?? true,
    isMetricsEnabled: config.isMetricsEnabled ?? true,
    defaultTimespan: config.defaultTimespan ?? '24h',
    defaultResolution: config.defaultResolution ?? 'medium',
    tinkerbellJob: config.tinkerbellJob ?? 'tinkerbell',
  };
};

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
  const normalizedEffective =
    effective === undefined ? null : validateSettings({ [cluster]: effective }, cluster);
  if (normalizedEffective && isClusterObject(effective)) {
    const result = { ...normalizedEffective };
    for (const field of Object.keys(result) as Array<keyof ClusterData>) {
      if (Object.hasOwn(effective, field) && effective[field] !== undefined) continue;
      if (isManaged(cluster, field)) {
        delete result[field];
      } else if (field === 'autoDetect' && result.address) {
        delete result.autoDetect;
      }
    }
    return result;
  }
  if (effective !== undefined || isManaged(cluster)) return null;
  const stored = config?.[cluster];
  if (stored === undefined) return null;
  const draft = validateEditableClusterConfig(cluster, stored);
  if (
    draft?.isMetricsEnabled &&
    draft.autoDetect === undefined &&
    !draft.address &&
    !isManaged(cluster, 'autoDetect')
  ) {
    return { ...draft, autoDetect: true };
  }
  return draft;
}

function validateEditableClusterConfig(cluster: string, config: ClusterData): ClusterData | null {
  if (!isClusterObject(config)) return null;
  const editable = getEditableClusterConfig(cluster, config);
  return validateSettings({ [cluster]: editable }, cluster, false);
}

/** Keep administrator-managed fields out of the user's saved configuration. */
export function getEditableClusterConfig(cluster: string, config: ClusterData): ClusterData {
  const result = { ...config };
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

function setMetricsEnabled(cluster: string, isMetricsEnabled: boolean): boolean {
  if (!cluster || isManaged(cluster, 'isMetricsEnabled')) return false;

  const effective = settingsAPI?.get(PLUGIN_NAME, cluster, cluster);
  if (effective !== undefined && !validateSettings({ [cluster]: effective }, cluster)) return false;

  // Persist the user's choices, not a snapshot of inherited defaults.
  const stored = configStore.get()?.[cluster];
  const draft = validateEditableClusterConfig(cluster, stored === undefined ? {} : stored);
  if (!draft) return false;

  configStore.update({
    [cluster]: { ...draft, isMetricsEnabled },
  });
  return true;
}

export function enableMetrics(cluster: string) {
  return setMetricsEnabled(cluster, true);
}

export function disableMetrics(cluster: string) {
  return setMetricsEnabled(cluster, false);
}

export function useMetricsVisibility(cluster: string) {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  return (enabled: boolean) => {
    const update = enabled ? enableMetrics : disableMetrics;
    if (!update(cluster)) {
      enqueueSnackbar(
        t('Could not change metrics visibility. Check the Prometheus settings for this cluster.'),
        {
          variant: 'error',
        }
      );
    }
  };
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
 * Returns a PromQL regex matching the names of the pods that a Job, or the Jobs of a CronJob,
 * create. A Job names its pods `<job>-<5 random characters>`, or `<job>-<index>-<5 random
 * characters>` when it's Indexed, and a CronJob names its Jobs `<cronjob>-<scheduled time in
 * minutes>`. Matching that shape, rather than every pod starting with the name, leaves out the
 * pods of most other workloads whose names start with the same prefix.
 *
 * Pod name prefixes are cut to 58 characters, so the pods of a Job named with over 57
 * characters, or over 48 for a CronJob, aren't matched. With Indexed Jobs, the limit is lower
 * by the length of `<index>-`.
 *
 * @param kind - `Job` or `CronJob`.
 * @param job - The Job or CronJob.
 * @returns The regex, for a `pod=~` matcher.
 */
export function jobPodNamePattern(
  kind: 'Job' | 'CronJob',
  job: {
    metadata: { name: string };
    spec?: { completionMode?: string; jobTemplate?: { spec?: { completionMode?: string } } };
  }
) {
  // A name can have dots, which would match any character. `[.]` needs no escaping inside a
  // PromQL string, unlike `\.`.
  const jobName = job.metadata.name.replace(/\./g, '[.]');
  if (kind === 'CronJob') {
    // The scheduled time, in minutes since 1970, has 8 digits. The index is optional because
    // a CronJob's template can change completion mode, while its existing Jobs keep theirs.
    return `${jobName}-[0-9]{8,}-([0-9]+-)?[a-z0-9]{5}`;
  }
  const index = job.spec?.completionMode === 'Indexed' ? '[0-9]+-' : '';
  return `${jobName}-${index}[a-z0-9]{5}`;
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
