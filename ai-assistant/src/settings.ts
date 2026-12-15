/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0
 */

import { getEnabledToolIds } from '@headlamp-k8s/ai-common/tools/settings/enabledTools';
import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import type { PluginConfig } from './pluginState';

export const PLUGIN_NAME = '@headlamp-k8s/ai-assistant';

export type ManagedSettingKey =
  | 'previewEnabled'
  | 'proactiveDiagnosisEnabled'
  | 'enabledTools'
  | 'holmesNamespace'
  | 'holmesServiceName'
  | 'holmesPort';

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
  getValidated?<T>(
    pluginName: string,
    options?: { clusterName?: string; candidate?: unknown }
  ):
    | { valid: true; value: T; errors: [] }
    | { valid: false; value?: undefined; error?: unknown; errors: unknown[] };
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
const validatePluginSettings = (value: unknown) =>
  settingsAPI?.validateForPlugin
    ? settingsAPI.validateForPlugin<PluginConfig>(PLUGIN_NAME, value)
    : undefined;

export function hasSchemaSettingsAPI(): boolean {
  return typeof settingsAPI?.validateForPlugin === 'function';
}

export const MANAGED_DEFAULTS: Partial<PluginConfig> = {
  previewEnabled: true,
  proactiveDiagnosisEnabled: false,
  enabledTools: [],
  holmesNamespace: 'default',
  holmesServiceName: 'holmesgpt-holmes',
  holmesPort: 80,
};

function legacyValueIsSafe(key: ManagedSettingKey, value: unknown): boolean {
  if (key === 'previewEnabled' || key === 'proactiveDiagnosisEnabled') {
    return typeof value === 'boolean';
  }
  if (key === 'enabledTools') {
    return Array.isArray(value) && value.every(item => typeof item === 'string');
  }
  if (key === 'holmesPort') {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 65535;
  }
  return (
    typeof value === 'string' && value.length <= 63 && /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(value)
  );
}

function validateValue<K extends ManagedSettingKey>(
  key: K,
  value: unknown
): PluginConfig[K] | undefined {
  const candidateValue = key === 'enabledTools' ? normalizeEnabledTools(value) : value;
  if (!settingsAPI) {
    return legacyValueIsSafe(key, candidateValue) ? (candidateValue as PluginConfig[K]) : undefined;
  }
  const candidate = Object.create(null);
  Object.defineProperty(candidate, key, {
    configurable: true,
    enumerable: true,
    writable: true,
    value: candidateValue,
  });
  const result = validatePluginSettings(candidate);
  if (!result) {
    return legacyValueIsSafe(key, candidateValue) ? (candidateValue as PluginConfig[K]) : undefined;
  }
  if (!result.valid) return undefined;
  const validatedSettings = result.settings;
  if (
    typeof validatedSettings !== 'object' ||
    validatedSettings === null ||
    !Object.prototype.hasOwnProperty.call(validatedSettings, key)
  ) {
    return undefined;
  }
  return (validatedSettings as PluginConfig)[key];
}

function fallback<K extends ManagedSettingKey>(key: K): PluginConfig[K] | undefined {
  return MANAGED_DEFAULTS[key];
}

function normalizeEnabledTools(value: unknown): string[] | unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const explicitlyEnabled = Object.entries(value)
    .filter(([, enabled]) => enabled === true)
    .map(([toolId]) => toolId);
  return Array.from(new Set([...getEnabledToolIds({ enabledTools: value }), ...explicitlyEnabled]));
}

function managedCandidate(config: PluginConfig | null | undefined): Partial<PluginConfig> {
  const candidate: Partial<PluginConfig> = {};
  for (const key of [
    'previewEnabled',
    'proactiveDiagnosisEnabled',
    'enabledTools',
    'holmesNamespace',
    'holmesServiceName',
    'holmesPort',
  ] as const) {
    if (config?.[key] !== undefined) {
      Object.assign(candidate, {
        [key]: key === 'enabledTools' ? normalizeEnabledTools(config[key]) : config[key],
      });
    }
  }
  return candidate;
}

export function getManagedSetting<K extends ManagedSettingKey>(
  key: K,
  config: PluginConfig | null | undefined,
  clusterName?: string
): PluginConfig[K] | undefined {
  const activeCluster = clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined;
  const resolved = settingsAPI?.getValidated?.<PluginConfig>(PLUGIN_NAME, {
    clusterName: activeCluster,
    candidate: managedCandidate(config),
  });
  if (resolved) {
    if (!resolved.valid) return fallback(key);
    return resolved.value?.[key] ?? fallback(key);
  }
  const effective = settingsAPI?.get(PLUGIN_NAME, key, activeCluster);
  if (effective !== undefined) return validateValue(key, effective) ?? fallback(key);
  if (
    settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, key) === true
  ) {
    return fallback(key);
  }
  if (config?.[key] === undefined && key === 'enabledTools') return undefined;
  return validateValue(key, config?.[key]) ?? fallback(key);
}

export function isManagedSettingHidden(key: ManagedSettingKey): boolean {
  return settingsAPI?.isHidden(PLUGIN_NAME, key) === true;
}

export function isManagedSettingDisabled(key: ManagedSettingKey): boolean {
  return settingsAPI?.isDisabled(PLUGIN_NAME, key) === true;
}

export function getEffectivePluginConfig(
  config: PluginConfig | null | undefined,
  clusterName?: string
): PluginConfig {
  const stored = config ?? {};
  return {
    ...stored,
    previewEnabled: getManagedSetting('previewEnabled', stored, clusterName),
    proactiveDiagnosisEnabled: getManagedSetting('proactiveDiagnosisEnabled', stored, clusterName),
    enabledTools: getManagedSetting('enabledTools', stored, clusterName),
    holmesNamespace: getManagedSetting('holmesNamespace', stored, clusterName),
    holmesServiceName: getManagedSetting('holmesServiceName', stored, clusterName),
    holmesPort: getManagedSetting('holmesPort', stored, clusterName),
  };
}
