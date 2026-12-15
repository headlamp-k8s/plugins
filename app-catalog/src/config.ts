/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0
 */

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import { useSelector } from 'react-redux';

export const PLUGIN_NAME = 'app-catalog';

export interface AppCatalogConfig {
  showOnlyVerified?: boolean;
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

export const store = new HeadlampPlugin.ConfigStore<AppCatalogConfig>(PLUGIN_NAME);
const useStoredConfig = store.useConfig();

/** Resolve the inline and generated settings view to one effective value. */
export function getShowOnlyVerified(config = store.get(), clusterName?: string): boolean {
  const effective = settingsAPI?.get(
    PLUGIN_NAME,
    'showOnlyVerified',
    clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined
  );
  const candidate = effective === undefined ? config?.showOnlyVerified : effective;
  if (effective === undefined && (isVerifiedSettingHidden() || isVerifiedSettingDisabled())) {
    return true;
  }
  return typeof candidate === 'boolean' &&
    (settingsAPI?.validateForPlugin
      ? settingsAPI.validateForPlugin(PLUGIN_NAME, {
          showOnlyVerified: candidate,
        }).valid === true
      : true)
    ? candidate
    : true;
}

export function isVerifiedSettingHidden(): boolean {
  return settingsAPI?.isHidden(PLUGIN_NAME, 'showOnlyVerified') === true;
}

export function isVerifiedSettingDisabled(): boolean {
  return settingsAPI?.isDisabled(PLUGIN_NAME, 'showOnlyVerified') === true;
}

/** Subscribe to user and administrator changes for catalog consumers. */
export function useShowOnlyVerified(): {
  value: boolean;
  hidden: boolean;
  disabled: boolean;
} {
  const config = useStoredConfig();
  useSelector((state: any) => state.adminSettings);
  return {
    value: getShowOnlyVerified(config),
    hidden: isVerifiedSettingHidden(),
    disabled: isVerifiedSettingDisabled(),
  };
}
