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
};

function getSettingsAPI(): PluginSettingsAPI | undefined {
  try {
    return (HeadlampPlugin as typeof HeadlampPlugin & { Settings?: PluginSettingsAPI }).Settings;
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
export function getConfigStore(): HeadlampPlugin.ConfigStore<Conf> {
  return new HeadlampPlugin.ConfigStore<Conf>(PLUGIN_NAME);
}

function getEffectiveSetting<K extends keyof Conf>(
  key: K,
  clusterName?: string
): Conf[K] | undefined {
  const activeCluster = clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined;
  const effective = settingsAPI?.get(PLUGIN_NAME, key, activeCluster);
  if (effective !== undefined) {
    return effective as Conf[K];
  }
  if (
    settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, key) === true
  ) {
    return undefined;
  }
  return getConfigStore().get()?.[key];
}

const NAMESPACE_PATTERN = /^[a-z0-9](?:[-a-z0-9]*[a-z0-9])?$/;
const SERVICE_PATTERN = /^[a-z0-9](?:[-a-z0-9.]*[a-z0-9])?(?::[a-z0-9](?:[-a-z0-9]*[a-z0-9])?)?$/;

/** Test whether a namespace is safe to interpolate into the Kubernetes API path. */
export function isValidNamespace(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 63 && NAMESPACE_PATTERN.test(value);
}

/** Test whether a service reference is safe to interpolate into the Kubernetes API path. */
export function isValidServiceReference(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 79 && SERVICE_PATTERN.test(value);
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
  return typeof value === 'string' ? value : '$';
}

/** Return an allowed effective timespan, falling back to the legacy default. */
export function getDisplayTimespan(clusterName?: string): string {
  const value = getEffectiveSetting('defaultTimespan', clusterName);
  const allowed = ['today', 'yesterday', '24h', '48h', 'week', 'lastweek', '7d', '14d'];
  return typeof value === 'string' && allowed.includes(value) ? value : '14d';
}

/** Return whether cost columns are enabled, including administrator overrides. */
export function isEnabledInListView(clusterName?: string): boolean {
  const value = getEffectiveSetting('isEnabledInListView', clusterName);
  return typeof value === 'boolean' ? value : true;
}
