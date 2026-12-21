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

import type { CommandRunner } from '@headlamp-k8s/ai-common/providers/detectProvider';
import {
  BrowserSkillCache,
  createFetchHttpClient,
  createNoopFileSystem,
} from '@headlamp-k8s/ai-common/skills/adapters/browser';
import { getSkillsConfig, getSkillSourceIdentity } from '@headlamp-k8s/ai-common/skills/config';
import {
  getSkillContent,
  getSkillContentSizeBytes,
} from '@headlamp-k8s/ai-common/skills/parseSkill';
import { SkillManager } from '@headlamp-k8s/ai-common/skills/SkillManager';
import { AiUiI18nProvider } from '@headlamp-k8s/ai-ui/AiUiI18nProvider';
import {
  type DefaultSectionWrapperProps,
  DefaultSettingsTable,
  type DefaultSettingsTableProps,
} from '@headlamp-k8s/ai-ui/components/defaults/DefaultSlots';
import type { DeveloperOptionsConfig } from '@headlamp-k8s/ai-ui/components/settings/DeveloperSettings';
import { SettingsPage } from '@headlamp-k8s/ai-ui/components/settings/SettingsPage';
import { isAksDesktopHost } from '@headlamp-k8s/ai-ui/mcp/host';
import { isTestModeCheck } from '@headlamp-k8s/ai-ui/testing/testMode';
import { Headlamp, runCommand, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Paper, Typography } from '@mui/material';
import { useSnackbar } from 'notistack';
import React from 'react';

// pluginRunCommand is injected as a scope variable by Headlamp's plugin runner.
// Using declare const lets TypeScript reference it without an explicit definition.
declare const pluginRunCommand: typeof runCommand;
import {
  HOLMES_SERVICE_NAME,
  HOLMES_SERVICE_NAMESPACE,
  HOLMES_SERVICE_PORT,
} from '../../holmesClient';
import { createPluginCommandRunner } from '../../pluginCommandRunner';
import {
  getAllAvailableTools,
  getEnabledToolIdsIncludingMCP,
  isToolEnabled,
  pluginStore,
  toggleTool,
  usePluginConfig,
} from '../../pluginState';
import {
  hasSchemaSettingsAPI,
  isManagedSettingDisabled,
  isManagedSettingHidden,
  type ManagedSettingKey,
} from '../../settings';

/** Skill display info shape (mirrors SkillsViewerDialog.SkillDisplayInfo). */
interface SkillDisplayInfo {
  name: string;
  description: string;
  source: string;
  content: string;
  contentSizeBytes: number;
  version?: string;
  author?: string;
  tags?: string[];
}

/**
 * Adapts the shared settings sections to Headlamp's native section layout.
 *
 * @param props - Section heading, actions, and content.
 * @returns Native settings section.
 */
export function SettingsSection({ title, children, actions }: DefaultSectionWrapperProps) {
  return (
    <Box sx={{ mb: 4 }}>
      <SectionBox
        title={
          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
            <Box sx={{ minWidth: 0, maxWidth: '100%' }}>
              <Typography variant="h5" component="h2">
                {title}
              </Typography>
            </Box>
            {actions && <Box sx={{ ml: 'auto', maxWidth: '100%' }}>{actions}</Box>}
          </Box>
        }
        sx={{ px: 0, pt: 2 }}
      >
        {children}
      </SectionBox>
    </Box>
  );
}

/**
 * Gives descriptive settings the available width while keeping controls at the trailing edge.
 *
 * @param props - Setting labels and controls.
 * @returns Theme-aware settings rows.
 */
export function SettingsRows(props: DefaultSettingsTableProps) {
  return (
    <Paper variant="outlined" sx={{ px: 2 }}>
      <DefaultSettingsTable {...props} />
    </Paper>
  );
}

/**
 * Plugin settings page for the AI Assistant.
 *
 * Thin wrapper around the framework-agnostic {@link SettingsPage} component
 * from `@headlamp-k8s/ai-ui`. Injects headlamp-plugin-specific dependencies
 * (plugin store, command runner, Holmes constants).
 *
 * Registered with `registerPluginSettings` so it appears on the Headlamp
 * settings route.
 */
export default function Settings() {
  const savedConfigs = usePluginConfig();
  const { enqueueSnackbar } = useSnackbar();
  const { t, i18n } = useTranslation();

  // Persistent SkillManager for the viewer (reuses cache across opens)
  const skillManagerRef = React.useRef<SkillManager | null>(null);

  const loadSkills = React.useCallback(
    async (
      onProgress?: (progress: any) => void,
      sourceIdentity?: string,
      forceReload?: boolean
    ): Promise<SkillDisplayInfo[]> => {
      if (!skillManagerRef.current) {
        skillManagerRef.current = new SkillManager(createNoopFileSystem(), createFetchHttpClient());
        skillManagerRef.current.setSkillCache(new BrowserSkillCache());
      }
      if (forceReload) {
        skillManagerRef.current.invalidateCache();
      }
      const config = getSkillsConfig(pluginStore.get());

      // When a source identity is given, load only that exact URL/path source.
      // the progress bar between sources when showing a per-repo download)
      const filteredConfig = sourceIdentity
        ? {
            ...config,
            sources: config.sources.filter(
              source => getSkillSourceIdentity(source) === sourceIdentity
            ),
          }
        : config;

      const enabledCount = filteredConfig.sources.filter(s => s.enabled).length;
      if (enabledCount === 0) {
        return [];
      }

      const { skills, errors } = await skillManagerRef.current.loadAllSkillsWithErrors(
        filteredConfig,
        onProgress ? (_url, p) => onProgress(p) : undefined,
        forceReload
      );

      // Surface per-source errors so the user knows what failed
      for (const err of errors) {
        enqueueSnackbar(
          t('Skill source "{{sourceUrl}}" failed: {{error}}', {
            sourceUrl: err.sourceUrl,
            error: err.error,
          }),
          {
            variant: 'error',
            autoHideDuration: 8000,
          }
        );
      }

      return skills.map(s => ({
        name: s.metadata.name,
        description: s.metadata.description,
        source: s.source,
        content: getSkillContent(s),
        contentSizeBytes: getSkillContentSizeBytes(s),
        version: s.metadata.version,
        author: s.metadata.author,
        tags: s.metadata.tags,
      }));
    },
    [enqueueSnackbar, t]
  );

  const handleSkillsLoadComplete = React.useCallback(
    (result: { count: number; error?: string }) => {
      if (result.error) {
        enqueueSnackbar(t('Failed to load skills: {{error}}', { error: result.error }), {
          variant: 'error',
        });
      } else {
        enqueueSnackbar(
          result.count === 1
            ? t('Loaded 1 skill from configured sources.')
            : t('Loaded {{count}} skills from configured sources.', { count: result.count }),
          { variant: result.count > 0 ? 'success' : 'info' }
        );
      }
    },
    [enqueueSnackbar, t]
  );

  // Command runner for CLI-based provider detection
  const [commandRunner, setCommandRunner] = React.useState<CommandRunner | null>(null);
  const isRunningAsApp = Headlamp.isRunningAsApp();
  React.useEffect(() => {
    if (typeof pluginRunCommand !== 'undefined') {
      console.info(
        '[ai-assistant auto-detect] GitHub and Azure CLI command runner is available: ' +
          'pluginRunCommand was injected.'
      );
      setCommandRunner(() =>
        createPluginCommandRunner((command, args, options) =>
          pluginRunCommand(command as Parameters<typeof pluginRunCommand>[0], args, options)
        )
      );
    } else {
      console.warn(
        '[ai-assistant auto-detect] GitHub and Azure CLI detection is unavailable: ' +
          'pluginRunCommand was not injected. Ensure Headlamp grants runCmd-gh and runCmd-az permissions.'
      );
    }
    if (!isRunningAsApp) {
      console.warn(
        '[ai-assistant auto-detect] Auto Detect UI is unavailable: ' +
          'Headlamp.isRunningAsApp() returned false.'
      );
    }
  }, [isRunningAsApp]);

  const pluginSettings = savedConfigs;
  const isTestMode = isTestModeCheck() || savedConfigs?.testMode === true;
  // AKS Desktop ships its own agent, so Holmes is not offered there.
  const holmesEnabled = !isAksDesktopHost();
  const hidden = (key: ManagedSettingKey) => isManagedSettingHidden(key);
  const disabled = (key: ManagedSettingKey) => isManagedSettingDisabled(key);
  const holmesFields = ['holmesNamespace', 'holmesServiceName', 'holmesPort'] as const;

  return (
    <AiUiI18nProvider i18n={i18n}>
      <SettingsPage
        SectionWrapper={SettingsSection}
        SettingsTable={SettingsRows}
        savedConfigs={savedConfigs}
        onConfigsChange={configs => pluginStore.update(configs as any)}
        onTermsAccept={configs => pluginStore.update(configs as any)}
        commandRunner={commandRunner}
        dismissedProviders={(pluginStore.get() as any)?.autoDetectDismissedProviders || []}
        onDismissProviders={keys => {
          const current = pluginStore.get() || {};
          pluginStore.update({ ...current, autoDetectDismissedProviders: keys } as any);
        }}
        tools={hidden('enabledTools') ? undefined : getAllAvailableTools()}
        toolsDisabled={disabled('enabledTools')}
        isToolEnabled={toolId => isToolEnabled(pluginSettings, toolId)}
        onToolToggle={async toolId => {
          if (disabled('enabledTools')) return;
          let enabledTools = pluginSettings?.enabledTools;
          // The settings schema declares enabledTools as string[]. When nothing is stored yet
          // (or a legacy map is stored), start from the effective enabled IDs so toggleTool
          // keeps the array shape instead of writing a map. MCP tools are included because
          // they are enabled by default while enabledTools is unset.
          if (hasSchemaSettingsAPI() && !Array.isArray(enabledTools)) {
            enabledTools = await getEnabledToolIdsIncludingMCP(pluginSettings);
          }
          pluginStore.update(toggleTool({ enabledTools }, toolId));
        }}
        isRunningAsApp={isRunningAsApp}
        configStore={pluginStore}
        loadSkills={loadSkills}
        onSkillsLoadComplete={handleSkillsLoadComplete}
        onHolmesConfigChange={
          holmesEnabled
            ? (patch: Record<string, any>) => {
                if (
                  Object.keys(patch).some(
                    key =>
                      (holmesFields as readonly string[]).includes(key) &&
                      (hidden(key as ManagedSettingKey) || disabled(key as ManagedSettingKey))
                  )
                ) {
                  return;
                }
                const current = pluginStore.get() || {};
                pluginStore.update({ ...current, ...patch });
              }
            : undefined
        }
        defaultHolmesNamespace={HOLMES_SERVICE_NAMESPACE}
        defaultHolmesServiceName={HOLMES_SERVICE_NAME}
        defaultHolmesPort={HOLMES_SERVICE_PORT}
        hiddenHolmesFields={holmesFields.filter(hidden)}
        disabledHolmesFields={holmesFields.filter(disabled)}
        previewEnabled={savedConfigs?.previewEnabled ?? true}
        previewVisible={!hidden('previewEnabled')}
        previewDisabled={disabled('previewEnabled')}
        onPreviewChange={enabled => {
          if (disabled('previewEnabled')) return;
          const current = pluginStore.get() || {};
          pluginStore.update({ ...current, previewEnabled: enabled });
        }}
        proactiveDiagnosisEnabled={savedConfigs?.proactiveDiagnosisEnabled ?? false}
        proactiveDiagnosisVisible={!hidden('proactiveDiagnosisEnabled')}
        proactiveDiagnosisDisabled={disabled('proactiveDiagnosisEnabled')}
        onProactiveDiagnosisChange={enabled => {
          if (disabled('proactiveDiagnosisEnabled')) return;
          const current = pluginStore.get() || {};
          pluginStore.update({ ...current, proactiveDiagnosisEnabled: enabled });
        }}
        isTestMode={isTestMode}
        onTestModeChange={enabled => {
          const current = pluginStore.get() || {};
          pluginStore.update({ ...current, testMode: enabled });
        }}
        hasShownConfigPopover={savedConfigs?.configPopoverShown || false}
        onResetPopover={() => {
          const current = pluginStore.get() || {};
          pluginStore.update({ ...current, configPopoverShown: false });
        }}
        devOptions={savedConfigs?.devOptions ?? {}}
        onDevOptionsChange={(options: DeveloperOptionsConfig) => {
          const current = pluginStore.get() || {};
          pluginStore.update({ ...current, devOptions: options });
        }}
      />
    </AiUiI18nProvider>
  );
}
