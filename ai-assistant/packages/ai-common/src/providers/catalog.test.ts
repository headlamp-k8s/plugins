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

import { describe, expect, it } from 'vitest';
import { getDefaultConfig, getProviderById, getProviderFields, modelProviders } from './catalog';

describe('modelConfig', () => {
  it('includes a copilot provider', () => {
    const copilot = getProviderById('copilot');
    expect(copilot).toBeDefined();
    expect(copilot!.name).toBe('GitHub Copilot');
    expect(copilot!.icon).toBe('ai-providers:copilot');
  });

  it('copilot provider has apiKey and model fields', () => {
    const fields = getProviderFields('copilot');
    const fieldNames = fields.map(f => f.name);
    expect(fieldNames).toContain('apiKey');
    expect(fieldNames).toContain('model');
  });

  it('copilot provider default model is gpt-5.6-sol', () => {
    const defaults = getDefaultConfig('copilot');
    expect(defaults.model).toBe('gpt-5.6-sol');
  });

  it('all providers have unique IDs', () => {
    const ids = modelProviders.map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uses a current Azure default and keeps settings and chat suggestions synchronized', () => {
    const azure = getProviderById('azure');
    const options = getProviderFields('azure').find(field => field.name === 'model')?.options;
    expect(getDefaultConfig('azure').model).toBe('gpt-5.4');
    expect(options).toEqual([
      'gpt-5.6-sol',
      'gpt-5.6-terra',
      'gpt-5.6-luna',
      'gpt-5.4',
      'gpt-5.4-mini',
      'gpt-5.2',
      'gpt-5.1',
    ]);
    expect(azure?.models).toEqual(options);
  });

  it('includes each provider default in its model options', () => {
    for (const provider of modelProviders) {
      const modelField = provider.fields.find(field => field.name === 'model');
      if (modelField?.default !== undefined && modelField.type === 'select') {
        expect(Array.isArray(modelField.options), provider.id).toBe(true);
        expect(modelField.options, provider.id).toContain(modelField.default);
      }
    }
  });

  it('does not duplicate model suggestions within a provider', () => {
    for (const provider of modelProviders) {
      const options = provider.fields.find(field => field.name === 'model')?.options;
      for (const models of [options, provider.models]) {
        if (models) {
          expect(new Set(models).size, provider.id).toBe(models.length);
        }
      }
    }
  });

  it('does not suggest models excluded by the lifecycle policy', () => {
    const excludedModelsByProvider = {
      copilot: [
        'gpt-5.6-terra',
        'gpt-5.4',
        'gpt-5.2',
        'gpt-5.1',
        'gpt-4.1',
        'gpt-4o',
        'gpt-4o-mini',
        'o4-mini',
        'o3',
        'o3-mini',
        'o1',
        'o1-mini',
        'claude-sonnet-4',
        'claude-3.5-sonnet',
        'claude-3.5-haiku',
      ],
      openai: [
        'gpt-5.1',
        'gpt-4.1',
        'gpt-4.1-mini',
        'gpt-4o',
        'gpt-4o-mini',
        'gpt-5.1-mini',
        'gpt-5-mini',
        'o4-mini',
        'o3',
        'o3-mini',
        'o1',
        'o1-mini',
      ],
      azure: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o3-mini', 'o4-mini'],
      anthropic: ['claude-3-7-sonnet-20250219'],
      mistral: [
        'mistral-large-4',
        'mistral-medium-3-5',
        'mistral-medium-latest',
        'mistral-large-2512',
        'mistral-large-latest',
        'magistral-medium-2507',
        'magistral-small-2507',
      ],
      gemini: [
        'gemini-3.7-flash',
        'gemini-3.5-flash',
        'gemini-2.5-pro',
        'gemini-2.5-flash',
        'gemini-3-pro-preview',
        'gemini-3.1-flash-lite',
      ],
    };

    for (const [providerId, excludedModels] of Object.entries(excludedModelsByProvider)) {
      const options = getProviderFields(providerId).find(field => field.name === 'model')?.options;
      expect(Array.isArray(options), providerId).toBe(true);
      for (const excludedModel of excludedModels) {
        expect(options, `${providerId}: ${excludedModel}`).not.toContain(excludedModel);
      }
    }
  });

  it('copilot is listed before openai in provider order', () => {
    const ids = modelProviders.map(p => p.id);
    const copilotIndex = ids.indexOf('copilot');
    const openaiIndex = ids.indexOf('openai');
    expect(copilotIndex).toBeLessThan(openaiIndex);
  });

  it.each([
    ['openai', 'gpt-5.6-terra'],
    ['copilot', 'gpt-5.6-sol'],
  ])(
    'suggests current %s models without changing the existing default',
    (providerId, defaultModel) => {
      const options = getProviderFields(providerId).find(field => field.name === 'model')?.options;
      expect(options).toEqual(
        expect.arrayContaining([
          'gpt-6-luna',
          'gpt-6-sol',
          'gpt-6.1-sol',
          'gpt-6.1-terra',
          'gpt-6.2-astra',
          'gpt-6.2-sol',
        ])
      );
      expect(getDefaultConfig(providerId).model).toBe(defaultModel);
    }
  );

  it('suggests Gemini 4 while keeping the Flash default', () => {
    const options = getProviderFields('gemini').find(field => field.name === 'model')?.options;
    expect(options).toContain('gemini-4-argon');
    expect(getDefaultConfig('gemini').model).toBe('gemini-3.8-flash');
  });

  it('suggests GA Mistral Large with its exact API ID while keeping the Small default', () => {
    const options = getProviderFields('mistral').find(field => field.name === 'model')?.options;
    expect(options).toContain('mistral-large-4-0');
    expect(getDefaultConfig('mistral').model).toBe('mistral-small-2603');
  });

  it('suggests Claude 5.5 without changing the existing default', () => {
    const options = getProviderFields('anthropic').find(field => field.name === 'model')?.options;
    expect(options).toEqual(
      expect.arrayContaining(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'])
    );
    expect(getDefaultConfig('anthropic').model).toBe('claude-sonnet-5');
  });
});
