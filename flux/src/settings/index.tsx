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
import { K8s, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Typography } from '@mui/material';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Switch from '@mui/material/Switch';
import { type ChangeEvent, type ReactNode, useEffect, useId, useState } from 'react';
import { useSelector } from 'react-redux';

interface AutoSaveSwitchProps {
  label: string;
  onSave: (value: boolean) => void;
  defaultValue?: boolean;
  describedBy?: string;
  disabled?: boolean;
}

function AutoSaveSwitch({
  label,
  onSave,
  defaultValue,
  describedBy,
  disabled = false,
}: AutoSaveSwitchProps) {
  const [value, setValue] = useState(defaultValue);
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const newValue = event.target.checked;
    setValue(newValue);

    if (timer) {
      clearTimeout(timer);
    }

    const newTimer = setTimeout(() => onSave(newValue), 100);
    setTimer(newTimer);
  };

  useEffect(() => {
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [timer]);

  return (
    <Switch
      checked={disabled ? defaultValue : value}
      disabled={disabled}
      inputProps={{ 'aria-label': label, 'aria-describedby': describedBy }}
      onChange={handleChange}
    />
  );
}

function SettingsRows({ rows }: { rows: { name: string; value: ReactNode }[] }) {
  if (rows.length === 0) return null;

  return (
    <Paper variant="outlined" sx={{ mt: 2, px: 2 }}>
      {rows.map(row => (
        <Box
          component="label"
          key={row.name}
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            alignItems: 'center',
            gap: 2,
            py: 1.5,
            cursor: 'pointer',
            '&:not(:last-child)': {
              borderBottom: '1px solid',
              borderColor: 'divider',
            },
          }}
        >
          <Typography component="span" sx={{ overflowWrap: 'anywhere' }}>
            {row.name}
          </Typography>
          <Box component="span">{row.value}</Box>
        </Box>
      ))}
    </Paper>
  );
}

export interface PluginConfig {
  linkHRelToKs: boolean;
  overviewShowFilter: 'configured' | 'all';
  overviewSortFilter: string;
  /** Clusters, by name, where mutating actions are shown on Flux-managed resources. */
  allowFluxManagedActions: Record<string, boolean>;
}

const DEFAULT_CONFIG: PluginConfig = {
  linkHRelToKs: false,
  overviewShowFilter: 'configured',
  overviewSortFilter: 'failed',
  allowFluxManagedActions: {},
};

export const PLUGIN_NAME = '@headlamp-k8s/flux';
export const store = new HeadlampPlugin.ConfigStore<PluginConfig>(PLUGIN_NAME);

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
const validateSettings = (value: Record<string, unknown>) => {
  if (settingsAPI?.validateForPlugin) {
    return settingsAPI.validateForPlugin(PLUGIN_NAME, value).valid === true;
  }
  return Object.entries(value).every(([key, candidate]) => {
    if (key === 'linkHRelToKs') return typeof candidate === 'boolean';
    if (key === 'overviewShowFilter') {
      return candidate === 'configured' || candidate === 'all';
    }
    if (key === 'overviewSortFilter') return typeof candidate === 'string';
    if (key === 'allowFluxManagedActions') {
      return (
        typeof candidate === 'object' &&
        candidate !== null &&
        Object.values(candidate).every(item => typeof item === 'boolean')
      );
    }
    return false;
  });
};

function isValidFluxSetting<K extends keyof PluginConfig>(
  key: K,
  value: unknown
): value is PluginConfig[K] {
  return value !== undefined && validateSettings({ [key]: value });
}

function isManaged(key: keyof PluginConfig, clusterName?: string): boolean {
  return (
    settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
    settingsAPI?.isDisabled(PLUGIN_NAME, key) === true ||
    (key === 'allowFluxManagedActions' &&
      clusterName !== undefined &&
      (settingsAPI?.isHidden(PLUGIN_NAME, key, clusterName) === true ||
        settingsAPI?.isDisabled(PLUGIN_NAME, key, clusterName) === true))
  );
}

/** Resolve an effective setting without letting managed values fall back to user state. */
export function getFluxSetting<K extends keyof PluginConfig>(
  key: K,
  config = store.get(),
  clusterName?: string
): PluginConfig[K] | undefined {
  const effective = settingsAPI?.get(
    PLUGIN_NAME,
    key,
    clusterName ?? HeadlampPlugin.Utils.getCluster() ?? undefined
  );
  if (effective !== undefined) {
    return isValidFluxSetting(key, effective) ? effective : DEFAULT_CONFIG[key];
  }
  if (isManaged(key, clusterName)) {
    return undefined;
  }
  const stored = config?.[key];
  if (stored === undefined) {
    return undefined;
  }
  return isValidFluxSetting(key, stored) ? stored : DEFAULT_CONFIG[key];
}

export function isFluxSettingHidden(key: keyof PluginConfig): boolean {
  return isFluxSettingHiddenFor(key);
}

export function isFluxSettingDisabled(key: keyof PluginConfig): boolean {
  return isFluxSettingDisabledFor(key);
}

export function isFluxSettingHiddenFor(key: keyof PluginConfig, clusterName?: string): boolean {
  return (
    settingsAPI?.isHidden(PLUGIN_NAME, key) === true ||
    (key === 'allowFluxManagedActions' &&
      clusterName !== undefined &&
      settingsAPI?.isHidden(PLUGIN_NAME, key, clusterName) === true)
  );
}

export function isFluxSettingDisabledFor(key: keyof PluginConfig, clusterName?: string): boolean {
  return (
    settingsAPI?.isDisabled(PLUGIN_NAME, key) === true ||
    (key === 'allowFluxManagedActions' &&
      clusterName !== undefined &&
      settingsAPI?.isDisabled(PLUGIN_NAME, key, clusterName) === true)
  );
}

export function getFluxOverviewSortFilter(config: Partial<PluginConfig> = store.get()): string {
  const effective = getFluxSetting('overviewSortFilter', config as PluginConfig);
  if (effective !== undefined) return effective;
  return isManaged('overviewSortFilter')
    ? DEFAULT_CONFIG.overviewSortFilter
    : config?.overviewSortFilter ?? DEFAULT_CONFIG.overviewSortFilter;
}

export function getFluxOverviewShowFilter(
  config: Partial<PluginConfig> = store.get()
): PluginConfig['overviewShowFilter'] {
  const effective = getFluxSetting('overviewShowFilter', config as PluginConfig);
  if (effective !== undefined) return effective;
  return isManaged('overviewShowFilter')
    ? DEFAULT_CONFIG.overviewShowFilter
    : config?.overviewShowFilter ?? DEFAULT_CONFIG.overviewShowFilter;
}

/**
 * Whether mutating actions are shown on Flux-managed resources in the given cluster.
 * Clusters that were never opted in, including newly added ones, keep them hidden.
 */
export function areFluxManagedActionsAllowed(
  config: Partial<PluginConfig> | undefined,
  cluster: string
): boolean {
  return (
    getFluxSetting('allowFluxManagedActions', config as PluginConfig, cluster)?.[cluster] === true
  );
}

export function FluxSettings() {
  const { t } = useTranslation();
  const linkHRelLabel = t('Link HelmReleases to Kustomizations instead of HelmRepositories');
  const clusters = K8s.useClustersConf() || {};
  const actionsWarningId = useId();
  const adminSettings = useSelector((state: any) => state.adminSettings);
  const [currentConfig, setCurrentConfig] = useState<PluginConfig>(() => ({
    ...DEFAULT_CONFIG,
    ...store.get(),
  }));
  void adminSettings;

  // Merge into the latest stored config rather than this render's snapshot, so
  // switches saved within the same debounce window don't overwrite each other.
  function handleSave(update: Partial<PluginConfig>) {
    store.update(update);
    setCurrentConfig(prev => ({ ...prev, ...update }));
  }

  function handleClusterActionsSave(cluster: string, allowed: boolean) {
    if (
      isFluxSettingHiddenFor('allowFluxManagedActions', cluster) ||
      isFluxSettingDisabledFor('allowFluxManagedActions', cluster)
    ) {
      return;
    }
    const latestStored = store.get()?.allowFluxManagedActions ?? {};
    handleSave({
      allowFluxManagedActions: {
        ...latestStored,
        [cluster]: allowed,
      },
    });
  }

  const settingsRows = isFluxSettingHidden('linkHRelToKs')
    ? []
    : [
        {
          name: linkHRelLabel,
          value: (
            <AutoSaveSwitch
              label={linkHRelLabel}
              defaultValue={getFluxSetting('linkHRelToKs', currentConfig) ?? false}
              disabled={isFluxSettingDisabled('linkHRelToKs')}
              onSave={value => handleSave({ linkHRelToKs: value })}
            />
          ),
        },
      ];

  const resourceActionsRows = Object.keys(clusters)
    .filter(cluster => !isFluxSettingHiddenFor('allowFluxManagedActions', cluster))
    .map(cluster => ({
      name: cluster,
      value: (
        <AutoSaveSwitch
          key={cluster}
          label={t(
            'Show edit, scale, delete and rollback actions on Flux-managed resources in {{cluster}}',
            { cluster }
          )}
          defaultValue={areFluxManagedActionsAllowed(currentConfig, cluster)}
          disabled={isFluxSettingDisabledFor('allowFluxManagedActions', cluster)}
          onSave={allowed => handleClusterActionsSave(cluster, allowed)}
          describedBy={actionsWarningId}
        />
      ),
    }));

  return (
    <Box sx={{ pt: 2 }}>
      <Typography variant="h5" component="h2">
        {t('Map settings')}
      </Typography>
      <SettingsRows rows={settingsRows} />
      {resourceActionsRows.length > 0 && (
        <Box sx={{ mt: 4 }}>
          <Typography variant="h5" component="h2">
            {t('Resource actions')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t('Show edit, scale, delete and rollback actions on Flux-managed resources')}
          </Typography>
          <Typography
            variant="caption"
            component="p"
            color="text.secondary"
            id={actionsWarningId}
            sx={{ mt: 0.5 }}
          >
            {t(
              'Changes made in Headlamp may be reverted by Flux on the next reconciliation, or leave the cluster out of sync with Git. Intended for testing in non-production clusters.'
            )}
          </Typography>
          <SettingsRows rows={resourceActionsRows} />
        </Box>
      )}
    </Box>
  );
}
