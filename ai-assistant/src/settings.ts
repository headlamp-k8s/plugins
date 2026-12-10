/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0
 */

import { getAllAvailableTools } from '@headlamp-k8s/ai-common/tools/catalog/toolDefinitions';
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
  getSource?(
    pluginName: string,
    key: string,
    clusterName?: string
  ): 'hidden' | 'disabled' | 'user' | 'cluster' | 'default' | 'built-in';
  isHidden(pluginName: string, key: string): boolean;
  isDisabled(pluginName: string, key: string): boolean;
  validateForPlugin?<T>(
    pluginName: string,
    value: unknown
  ):
    | { valid: true; settings: T; errors: [] }
    | { valid: false; settings: unknown; errors: unknown[] };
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

const MANAGED_SETTING_KEYS: ManagedSettingKey[] = [
  'previewEnabled',
  'proactiveDiagnosisEnabled',
  'enabledTools',
  'holmesNamespace',
  'holmesServiceName',
  'holmesPort',
];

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

function normalizeEnabledTools(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const legacy = value as Record<string, unknown>;
  const catalogIds = getAllAvailableTools().map(tool => tool.id);
  const enabled = catalogIds.filter(
    toolId => !Object.prototype.hasOwnProperty.call(legacy, toolId) || Boolean(legacy[toolId])
  );
  for (const [toolId, isEnabled] of Object.entries(legacy)) {
    if (Boolean(isEnabled) && !enabled.includes(toolId)) enabled.push(toolId);
  }
  return enabled;
}

function normalizeCandidateValue(
  key: ManagedSettingKey,
  value: unknown,
  legacyUserValue: boolean
): unknown {
  return key === 'enabledTools' && legacyUserValue ? normalizeEnabledTools(value) : value;
}

function resolveCandidateValue(
  key: ManagedSettingKey,
  config: PluginConfig | null | undefined,
  activeCluster?: string
): unknown {
  const effective = settingsAPI?.get(PLUGIN_NAME, key, activeCluster);
  const managed =
    settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, key) === true;
  const value = effective !== undefined ? effective : managed ? undefined : config?.[key];
  if (value === undefined) return undefined;

  const source = settingsAPI?.getSource?.(PLUGIN_NAME, key, activeCluster);
  const legacyUserValue =
    source === 'user' ||
    (source === undefined && (effective === undefined || effective === config?.[key]));
  return normalizeCandidateValue(key, value, legacyUserValue);
}

function resolveManagedCandidate(
  config: PluginConfig | null | undefined,
  activeCluster?: string
): Partial<PluginConfig> {
  const candidate = Object.create(null) as Partial<PluginConfig>;
  for (const key of MANAGED_SETTING_KEYS) {
    const value = resolveCandidateValue(key, config, activeCluster);
    if (value !== undefined) {
      Object.defineProperty(candidate, key, {
        configurable: true,
        enumerable: true,
        writable: true,
        value,
      });
    }
  }
  return candidate;
}

function validatedManagedSettings(
  config: PluginConfig | null | undefined,
  activeCluster?: string
): { valid: boolean; settings: Partial<PluginConfig> } | undefined {
  if (!settingsAPI) return undefined;
  const candidate = resolveManagedCandidate(config, activeCluster);
  const validated = validateManagedCandidateWithCluster(candidate, activeCluster);
  if (validated?.valid) return validated;
  if (!validated) return undefined;

  const settings = Object.create(null) as Partial<PluginConfig>;
  for (const key of MANAGED_SETTING_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(candidate, key)) continue;
    const single = { [key]: candidate[key] } as Partial<PluginConfig>;
    const result = validateManagedCandidateWithCluster(single, activeCluster);
    if (result?.valid && Object.prototype.hasOwnProperty.call(result.settings, key)) {
      Object.defineProperty(settings, key, {
        configurable: true,
        enumerable: true,
        writable: true,
        value: result.settings[key],
      });
    }
  }
  return { valid: true, settings };
}

function validateManagedCandidateWithCluster(
  candidate: Partial<PluginConfig>,
  activeCluster?: string
):
  | { valid: true; settings: Partial<PluginConfig> }
  | { valid: false; settings: Partial<PluginConfig> }
  | undefined {
  const validated = settingsAPI?.getValidated?.<Partial<PluginConfig>>(PLUGIN_NAME, {
    clusterName: activeCluster,
    candidate,
  });
  if (validated) {
    return validated.valid
      ? { valid: true, settings: validated.value }
      : { valid: false, settings: {} };
  }
  const result = settingsAPI?.validateForPlugin?.<Partial<PluginConfig>>(PLUGIN_NAME, candidate);
  if (!result) return undefined;
  return result.valid ? { valid: true, settings: result.settings } : { valid: false, settings: {} };
}

function validateValue<K extends ManagedSettingKey>(
  key: K,
  value: unknown,
  legacyUserValue = false
): PluginConfig[K] | undefined {
  const candidateValue = normalizeCandidateValue(key, value, legacyUserValue);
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
  const result = settingsAPI.validateForPlugin?.<PluginConfig>(PLUGIN_NAME, candidate);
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

export function getManagedSetting<K extends ManagedSettingKey>(
  key: K,
  config: PluginConfig | null | undefined,
  clusterName?: string
): PluginConfig[K] | undefined {
  const activeCluster = clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined;
  return getManagedSettingFromSnapshot(
    key,
    config,
    activeCluster,
    validatedManagedSettings(config, activeCluster)
  );
}

function getManagedSettingFromSnapshot<K extends ManagedSettingKey>(
  key: K,
  config: PluginConfig | null | undefined,
  activeCluster: string | undefined,
  resolved: { valid: boolean; settings: Partial<PluginConfig> } | undefined
): PluginConfig[K] | undefined {
  if (resolved) {
    if (Object.prototype.hasOwnProperty.call(resolved.settings, key)) {
      return resolved.settings[key];
    }
    const managed =
      settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
      settingsAPI?.isDisabled(PLUGIN_NAME, key) === true;
    if (
      key === 'enabledTools' &&
      !managed &&
      settingsAPI?.get(PLUGIN_NAME, key, activeCluster) === undefined &&
      config?.[key] === undefined
    ) {
      return undefined;
    }
    return fallback(key);
  }
  const effective = settingsAPI?.get(PLUGIN_NAME, key, activeCluster);
  const source = settingsAPI?.getSource?.(PLUGIN_NAME, key, activeCluster);
  const legacyUserValue =
    source === 'user' || (source === undefined && effective === config?.[key]);
  if (effective !== undefined) {
    return validateValue(key, effective, legacyUserValue) ?? fallback(key);
  }
  if (
    settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, key) === true
  ) {
    return fallback(key);
  }
  if (config?.[key] === undefined && key === 'enabledTools') return undefined;
  return validateValue(key, config?.[key], true) ?? fallback(key);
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
  const activeCluster = clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined;
  const resolved = validatedManagedSettings(stored, activeCluster);
  return {
    ...stored,
    previewEnabled: getManagedSettingFromSnapshot(
      'previewEnabled',
      stored,
      activeCluster,
      resolved
    ),
    proactiveDiagnosisEnabled: getManagedSettingFromSnapshot(
      'proactiveDiagnosisEnabled',
      stored,
      activeCluster,
      resolved
    ),
    enabledTools: getManagedSettingFromSnapshot('enabledTools', stored, activeCluster, resolved),
    holmesNamespace: getManagedSettingFromSnapshot(
      'holmesNamespace',
      stored,
      activeCluster,
      resolved
    ),
    holmesServiceName: getManagedSettingFromSnapshot(
      'holmesServiceName',
      stored,
      activeCluster,
      resolved
    ),
    holmesPort: getManagedSettingFromSnapshot('holmesPort', stored, activeCluster, resolved),
  };
}
