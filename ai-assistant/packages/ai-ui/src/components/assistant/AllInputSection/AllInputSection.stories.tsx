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

import type { Meta, StoryObj } from '@storybook/react';
import { AIInputSection, type AIInputSectionProps } from './AllInputSection';

const meta = { title: 'AI UI/AllInputSection', component: AIInputSection } satisfies Meta<
  typeof AIInputSection
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const openAIConfig = {
  providerId: 'openai-compatible',
  displayName: 'OpenAI Compatible',
  config: { model: 'gpt-4o-mini' },
};
export const localAIConfig = {
  providerId: 'local',
  displayName: 'Local',
  config: { model: 'llama-3.1' },
};

export const baseInputArgs: AIInputSectionProps = {
  promptVal: 'Show unhealthy pods',
  setPromptVal: () => undefined,
  loading: false,
  isTestMode: false,
  activeConfig: openAIConfig,
  availableConfigs: [openAIConfig, localAIConfig],
  selectedModel: 'gpt-4o-mini',
  enabledTools: ['kubernetes_api_request'],
  onSend: () => undefined,
  onStop: () => undefined,
  onClearHistory: () => undefined,
  onConfigChange: () => undefined,
  onTestModeResponse: () => undefined,
  onToggleAgentMode: () => undefined,
  onToolsChange: () => undefined,
};
export const Default: Story = { args: baseInputArgs };
export const Loading: Story = { args: { ...baseInputArgs, loading: true } };
export const AgentMode: Story = { args: { ...baseInputArgs, isAgentMode: true } };
export const TestMode: Story = { args: { ...baseInputArgs, isTestMode: true } };
