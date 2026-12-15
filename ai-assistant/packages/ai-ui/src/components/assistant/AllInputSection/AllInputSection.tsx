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

import { getProviderById } from '@headlamp-k8s/ai-common/providers/catalog';
import type { StoredProviderConfig } from '@headlamp-k8s/ai-common/providers/savedConfigs';
import { Icon } from '@iconify/react';
import {
  Box,
  Button,
  CircularProgress,
  Grid,
  ListSubheader,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { AI_ASSISTANT_ICON } from '../../../icons/aiAssistantIcon';
import { getModelDisplayName, getProviderModelsForChat } from '../../../providers/modelProviders';
import { DefaultActionButton } from '../../defaults/DefaultSlots/DefaultSlots';
import type { ActionButtonSlotProps } from '../AIAssistantHeader/AIAssistantHeader';
import TestModeInput from '../TestModeInput/TestModeInput';

export type { ActionButtonSlotProps } from '../AIAssistantHeader/AIAssistantHeader';

/** Chat or agent mode selection. */
export type ChatMode = 'chat' | 'agent';

/** Props for a tools dialog component injected via composition. */
export interface ToolsDialogSlotProps {
  /** Whether the dialog is currently visible. */
  open: boolean;
  /** Callback invoked when the dialog is closed. */
  onClose: () => void;
  /** Array of currently enabled tool identifiers. */
  enabledTools: string[];
  /** Commits enabled built-in tools, optionally through an asynchronous host operation. */
  onToolsChange: (enabledTools: string[]) => void | Promise<void>;
  /** Whether administrator policy makes tool enablement read-only. */
  readOnly?: boolean;
}

/** Props for the AIInputSection component that contains the chat input and controls. */
export interface AIInputSectionProps {
  /** Current value of the prompt text field. */
  promptVal: string;
  /** Setter for the prompt text field value. */
  setPromptVal: (value: string) => void;
  /** Whether an AI request is currently in progress. */
  loading: boolean;
  /** Whether the assistant is operating in test mode. */
  isTestMode: boolean;
  /** The currently active provider configuration, or null if none is set. */
  activeConfig: StoredProviderConfig | null;
  /** All available saved provider configurations. */
  availableConfigs: StoredProviderConfig[];
  /** The currently selected model identifier. */
  selectedModel: string;
  /** Whether agent (multi-step) mode is enabled. */
  isAgentMode?: boolean;
  /** Current status of the agent mode availability check. */
  agentModeStatus?: 'idle' | 'checking' | 'found' | 'not-found';
  /** Whether a proactive diagnosis cycle is currently running. */
  isDiagnosisRunning?: boolean;
  /** A user message waiting for the current background item to finish. */
  isSendQueued?: boolean;
  onCancelQueuedSend?: () => void;
  /** Array of currently enabled tool identifiers. */
  enabledTools: string[];
  /** Callback to send a user prompt to the AI. */
  onSend: (prompt: string) => void;
  /** Callback to stop a running AI request. */
  onStop: () => void;
  /** Callback to clear the chat history. */
  onClearHistory: () => void;
  /** Callback invoked when the provider configuration or model selection changes. */
  onConfigChange: (config: StoredProviderConfig, model: string) => void;
  /** Callback to toggle agent mode on or off. */
  onToggleAgentMode?: (enabled: boolean) => void;
  /** Callback to inject a test-mode response into the chat. */
  onTestModeResponse: (
    content: string | object,
    type: 'assistant' | 'user',
    hasError?: boolean
  ) => void;
  /** Commits enabled built-in tools, optionally through an asynchronous host operation. */
  onToolsChange: (enabledTools: string[]) => void | Promise<void>;
  /** Whether administrator policy hides the tools dialog. */
  toolsHidden?: boolean;
  /** Whether administrator policy makes tool enablement read-only. */
  toolsReadOnly?: boolean;
  /** Chat mode ('chat' or 'agent'). */
  /** @deprecated Use `isAgentMode` and `onToggleAgentMode`; remove in the next major release. */
  chatMode?: ChatMode;
  /** Callback to change the chat mode. */
  /** @deprecated Use `onToggleAgentMode`; remove in the next major release. */
  onChatModeChange?: (mode: ChatMode) => void;
  /** Optional component to render the tools dialog. */
  ToolsDialogSlot?: React.ComponentType<ToolsDialogSlotProps>;
  /** Component used to render icon action buttons. Falls back to MUI IconButton + Tooltip. */
  ActionButtonSlot?: React.ComponentType<ActionButtonSlotProps>;
}

export const AIInputSection: React.FC<AIInputSectionProps> = ({
  promptVal,
  setPromptVal,
  loading,
  isTestMode,
  activeConfig,
  availableConfigs,
  selectedModel,
  isAgentMode,
  agentModeStatus = 'idle',
  isDiagnosisRunning = false,
  isSendQueued = false,
  onCancelQueuedSend,
  enabledTools,
  onSend,
  onStop,
  onClearHistory,
  onConfigChange,
  onTestModeResponse,
  onToggleAgentMode,
  onToolsChange,
  toolsHidden = false,
  toolsReadOnly = false,
  chatMode = 'chat',
  onChatModeChange,
  ToolsDialogSlot,
  ActionButtonSlot = DefaultActionButton,
}) => {
  const { t } = useTranslation();
  const [showToolsDialog, setShowToolsDialog] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const agentModeEnabled = isAgentMode ?? chatMode === 'agent';
  const handleAgentModeChange = (enabled: boolean): void => {
    if (onToggleAgentMode) {
      onToggleAgentMode(enabled);
    } else {
      onChatModeChange?.(enabled ? 'agent' : 'chat');
    }
  };
  const submitPrompt = (): void => {
    const prompt = promptVal.trim();
    if (!prompt || loading || isSendQueued) return;
    setPromptVal('');
    onSend(prompt);
  };

  const handleKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submitPrompt();
    }
  };

  const handleSendClick = (): void => submitPrompt();

  const handleProviderModelChange = (value: string): void => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      return;
    }
    if (!Array.isArray(parsed) || parsed.length !== 2) return;
    const [configIndex, modelName] = parsed;
    if (!Number.isInteger(configIndex) || typeof modelName !== 'string') return;
    const newConfig = availableConfigs[configIndex as number];
    if (newConfig) {
      onConfigChange(newConfig, modelName);
    }
  };

  /**
   * The active config is often a copy of the saved one, so reference equality
   * would report -1 and make the Select value fall outside its options.
   */
  const activeConfigIndex = React.useMemo(() => {
    if (!activeConfig) return -1;
    const byReference = availableConfigs.indexOf(activeConfig);
    if (byReference !== -1) return byReference;
    if (activeConfig.id) {
      const byId = availableConfigs.findIndex(config => config.id === activeConfig.id);
      if (byId !== -1) return byId;
    }
    return availableConfigs.findIndex(
      config =>
        config.providerId === activeConfig.providerId &&
        config.displayName === activeConfig.displayName
    );
  }, [activeConfig, availableConfigs]);

  const getCurrentValue = (): string => {
    // An empty value keeps MUI quiet while the configs are still loading.
    if (activeConfigIndex === -1) return '';
    return JSON.stringify([activeConfigIndex, selectedModel]);
  };

  const renderSelectValue = (selected: string): React.ReactNode => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(selected);
    } catch {
      parsed = [];
    }
    const configIndex = Array.isArray(parsed) && Number.isInteger(parsed[0]) ? parsed[0] : -1;
    const modelName = Array.isArray(parsed) && typeof parsed[1] === 'string' ? parsed[1] : '';
    const selectedConfig = availableConfigs[configIndex as number];
    const providerInfo = selectedConfig ? getProviderById(selectedConfig.providerId) : null;

    return (
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        {providerInfo && (
          <Icon
            icon={providerInfo.icon || 'mdi:server'}
            width="16px"
            height="16px"
            style={{ marginRight: 4 }}
            aria-hidden="true"
          />
        )}
        <Typography variant="body2" noWrap>
          {getModelDisplayName(modelName)}
        </Typography>
      </Box>
    );
  };

  return (
    <Box>
      {/* Test Mode Input Component */}
      <TestModeInput onAddTestResponse={onTestModeResponse} isTestMode={isTestMode} />

      {/* Proactive diagnosis in-progress banner */}
      {(isDiagnosisRunning || isSendQueued) && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            p: 1,
            mb: 1,
            borderRadius: 1,
            bgcolor: 'info.main',
            color: 'info.contrastText',
          }}
        >
          <CircularProgress
            size={16}
            aria-label={t('Proactive diagnosis progress')}
            sx={{ color: 'inherit' }}
          />
          <Typography variant="body2">
            {isSendQueued
              ? t('Message queued. Sending after the current analysis finishes.')
              : t('You can draft a message. Sending pauses queued background analyses.')}
          </Typography>
          {isSendQueued && onCancelQueuedSend && (
            <Button
              color="inherit"
              onClick={() => {
                onCancelQueuedSend();
                inputRef.current?.focus();
              }}
            >
              {t('Cancel queued message')}
            </Button>
          )}
        </Box>
      )}

      <TextField
        inputRef={inputRef}
        id="deployment-ai-prompt"
        onChange={event => setPromptVal(event.target.value)}
        onKeyDown={handleKeyDown}
        variant="outlined"
        value={promptVal}
        label={
          isTestMode
            ? t('Type user message (Test Mode)')
            : agentModeEnabled
            ? t('Ask Holmes (Agent Mode)')
            : t('Ask AI')
        }
        multiline
        fullWidth
        minRows={2}
        sx={{
          width: '100%',
          '& .MuiInputBase-root': {
            wordWrap: 'break-word',
            overflowX: 'hidden',
          },
        }}
      />

      <Grid
        container
        justifyContent="space-between"
        alignItems="center"
        sx={{
          '& > .MuiGrid-item': {
            maxWidth: '100% !important',
          },
        }}
      >
        <Grid
          item
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
            minWidth: 0,
            flex: '1 1 100%',
          }}
        >
          <ActionButtonSlot
            description={t('Clear History')}
            icon="mdi:broom"
            onClick={onClearHistory}
            iconButtonProps={{ disabled: loading || isDiagnosisRunning }}
          />

          {/* Mode Selector: Chat / Holmes Agent */}
          {!isTestMode && (onToggleAgentMode || onChatModeChange) && (
            <Box ml={1}>
              <Select
                inputProps={{ 'aria-label': t('Assistant mode') }}
                value={agentModeEnabled ? 'agent' : 'chat'}
                onChange={e => {
                  const mode = e.target.value;
                  handleAgentModeChange(mode === 'agent');
                }}
                size="small"
                sx={{ minWidth: 130, maxWidth: '100%', height: 32 }}
                variant="outlined"
                disabled={loading || isDiagnosisRunning || agentModeStatus === 'checking'}
                renderValue={selected => (
                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <Icon
                      icon={AI_ASSISTANT_ICON}
                      width="16px"
                      height="16px"
                      style={{ marginRight: 6 }}
                      aria-hidden="true"
                    />
                    <Typography variant="body2">
                      {selected === 'agent' ? t('Holmes Agent') : t('Chat')}
                    </Typography>
                  </Box>
                )}
              >
                <MenuItem value="chat">
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Icon icon={AI_ASSISTANT_ICON} width="16px" height="16px" aria-hidden="true" />
                    <Typography variant="body2">{t('Chat')}</Typography>
                  </Box>
                </MenuItem>
                <MenuItem value="agent">
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Icon icon={AI_ASSISTANT_ICON} width="16px" height="16px" aria-hidden="true" />
                    <Typography variant="body2">{t('Holmes Agent')}</Typography>
                  </Box>
                </MenuItem>
              </Select>
            </Box>
          )}

          {/* Provider Selection Dropdown – hidden in agent mode */}
          {availableConfigs.length > 0 && !isTestMode && !agentModeEnabled && (
            <Box ml={1} sx={{ display: 'flex', alignItems: 'center' }}>
              <Select
                inputProps={{ 'aria-label': t('Provider and model') }}
                value={getCurrentValue()}
                onChange={e => handleProviderModelChange(String(e.target.value))}
                size="small"
                sx={{ minWidth: 160, maxWidth: '100%', height: 32 }}
                variant="outlined"
                renderValue={renderSelectValue}
                MenuProps={{
                  PaperProps: {
                    style: {
                      maxHeight: 320,
                    },
                  },
                }}
              >
                {availableConfigs.map((config, configIndex) => {
                  const providerInfo = getProviderById(config.providerId);
                  const models = getProviderModelsForChat(config, availableConfigs);
                  return [
                    <ListSubheader
                      key={`provider-header-${configIndex}`}
                      sx={{ display: 'flex', alignItems: 'center', paddingLeft: 1 }}
                    >
                      <Icon
                        icon={providerInfo?.icon || 'mdi:server'}
                        width="16px"
                        height="16px"
                        style={{ marginRight: 8 }}
                        aria-hidden="true"
                      />
                      {config.displayName || providerInfo?.name || config.providerId}
                    </ListSubheader>,
                    ...models.map(model => (
                      <MenuItem
                        key={`${configIndex}-${model}`}
                        value={JSON.stringify([configIndex, model])}
                        selected={activeConfigIndex === configIndex && selectedModel === model}
                        sx={{ paddingLeft: 2 }}
                      >
                        <Typography variant="body2">{getModelDisplayName(model)}</Typography>
                        {activeConfigIndex === configIndex && selectedModel === model && (
                          <Typography
                            component="span"
                            variant="caption"
                            sx={{ ml: 1, color: 'primary.main' }}
                          >
                            {t('(Default)')}
                          </Typography>
                        )}
                      </MenuItem>
                    )),
                  ];
                })}
              </Select>
            </Box>
          )}

          {/* Tools Button */}
          {!toolsHidden && !isTestMode && !agentModeEnabled && (
            <Box ml={1}>
              <ActionButtonSlot
                description={t('Manage Tools')}
                icon="mdi:tools"
                onClick={() => setShowToolsDialog(true)}
                iconButtonProps={{ disabled: loading || isDiagnosisRunning }}
              />
            </Box>
          )}
        </Grid>

        <Grid item>
          {loading && !isDiagnosisRunning ? (
            <Button
              variant="contained"
              color="secondary"
              endIcon={<Icon icon="mdi:stop" width="20px" aria-hidden="true" />}
              onClick={onStop}
              size="small"
            >
              {t('Stop')}
            </Button>
          ) : (
            <Button
              variant="contained"
              endIcon={<Icon icon="mdi:send" width="20px" aria-hidden="true" />}
              onClick={handleSendClick}
              size="small"
              disabled={loading || isSendQueued || !promptVal.trim()}
            >
              {t('Send')}
            </Button>
          )}
        </Grid>
      </Grid>

      {/* Tools Dialog */}
      {!toolsHidden && ToolsDialogSlot && (
        <ToolsDialogSlot
          open={showToolsDialog}
          onClose={() => setShowToolsDialog(false)}
          enabledTools={enabledTools}
          onToolsChange={onToolsChange}
          readOnly={toolsReadOnly}
        />
      )}
    </Box>
  );
};

export default AIInputSection;
