/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0
 */

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import Ajv from 'ajv';
import { useSelector } from 'react-redux';
import packageMetadata from '../package.json';

export const PLUGIN_NAME = 'app-catalog';

export interface AppCatalogConfig {
  showOnlyVerified?: boolean;
}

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
const validateSettings = new Ajv({ allErrors: true, strict: false }).compile(
  packageMetadata.headlamp.settingsSchema
);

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
  return typeof candidate === 'boolean' && validateSettings({ showOnlyVerified: candidate })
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
