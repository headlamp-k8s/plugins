/*
 * Copyright 2025 The Kubernetes Authors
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
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { useSelector } from 'react-redux';

export interface KyvernoConfig {
  policyEngineHealthEnabled: boolean;
}

export const PLUGIN_NAME = '@headlamp-k8s/kyverno';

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

export const configStore = new HeadlampPlugin.ConfigStore<KyvernoConfig>(PLUGIN_NAME);
const useConfig = configStore.useConfig();

/** True when the host can generate the package-declared settings form. */
export function hasSchemaSettingsAPI(): boolean {
  return typeof settingsAPI?.validateForPlugin === 'function';
}

/** Resolve the effective health setting while preserving legacy user storage. */
export function isPolicyEngineHealthEnabled(
  config = configStore.get(),
  clusterName?: string
): boolean {
  const activeCluster = clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined;
  const effective = settingsAPI?.get(PLUGIN_NAME, 'policyEngineHealthEnabled', activeCluster);
  const managed =
    settingsAPI?.isHidden(PLUGIN_NAME, 'policyEngineHealthEnabled') === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, 'policyEngineHealthEnabled') === true;
  const candidate =
    effective === undefined && !managed ? config?.policyEngineHealthEnabled : effective;
  const value =
    typeof candidate === 'boolean' &&
    (!settingsAPI?.validateForPlugin ||
      settingsAPI.validateForPlugin(PLUGIN_NAME, {
        policyEngineHealthEnabled: candidate,
      }).valid === true)
      ? candidate
      : undefined;
  return value === true;
}

/** React subscription to user and administrator settings changes. */
export function useKyvernoConfig(): KyvernoConfig {
  const userConfig = useConfig();
  const cluster = K8s.useCluster();
  useSelector((state: any) => state.adminSettings);
  return {
    policyEngineHealthEnabled: isPolicyEngineHealthEnabled(userConfig, cluster ?? undefined),
  };
}
