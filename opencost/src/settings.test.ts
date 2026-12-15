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

import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  calls: [] as Array<[string, string, string | undefined]>,
  hidden: new Set<string>(),
  disabled: new Set<string>(),
  cluster: undefined as string | undefined,
  effective: {} as Record<string, unknown>,
  stored: {} as Record<string, unknown>,
  validatorAvailable: true,
  validationCalls: 0,
  discoveryClusters: [] as Array<string | undefined>,
  discovered: [true, 'opencost:9003', 'opencost'] as [boolean, string, string],
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => {
  class TestConfigStore<T> {
    get(): T | undefined {
      return state.stored as T;
    }
  }

  return {
    ConfigStore: TestConfigStore,
    Utils: {
      getCluster: () => state.cluster ?? null,
    },
    Settings: {
      get: vi.fn((plugin: string, key: string, cluster?: string) => {
        state.calls.push([plugin, key, cluster]);
        return state.effective[key];
      }),
      get validateForPlugin() {
        return state.validatorAvailable
          ? (_plugin: string, value: Record<string, unknown>) => {
              const entries = Object.entries(value);
              const valid =
                entries.length === 1 &&
                entries.every(([key, candidate]) => {
                  if (key === 'isEnabledInListView') return typeof candidate === 'boolean';
                  if (key === 'namespace') {
                    return (
                      typeof candidate === 'string' &&
                      candidate.length <= 63 &&
                      /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(candidate)
                    );
                  }
                  if (key === 'serviceURL') {
                    return (
                      typeof candidate === 'string' &&
                      candidate.length <= 79 &&
                      /^[a-z0-9]([-a-z0-9.]*[a-z0-9])?(?::[a-z0-9]([-a-z0-9]*[a-z0-9])?)?$/.test(
                        candidate
                      )
                    );
                  }
                  if (key === 'defaultTimespan') {
                    return [
                      'today',
                      'yesterday',
                      '24h',
                      '48h',
                      'week',
                      'lastweek',
                      '7d',
                      '14d',
                    ].includes(candidate as string);
                  }
                  if (key === 'displayCurrency') {
                    return typeof candidate === 'string' && candidate.length <= 16;
                  }
                  return false;
                });
              return { valid, settings: value, errors: [] };
            }
          : undefined;
      },
      isHidden: (_plugin: string, key: string) => state.hidden.has(key),
      isDisabled: (_plugin: string, key: string) => state.disabled.has(key),
    },
  };
});

vi.mock('./request', () => ({
  isOpenCostInstalled: vi.fn(async (cluster?: string) => {
    state.discoveryClusters.push(cluster);
    return state.discovered;
  }),
}));

import {
  getDisplayCurrency,
  getDisplayTimespan,
  getServiceDetails,
  hasSchemaSettingsAPI,
  isEnabledInListView,
  isValidNamespace,
  isValidServiceReference,
} from './utils';

const packageMetadata = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
  headlamp?: { settingsSchema?: Record<string, unknown> };
};
const schema = packageMetadata.headlamp?.settingsSchema;

describe('OpenCost settings schema', () => {
  it('declares the generated-form controls and existing defaults', () => {
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: {
        isEnabledInListView: { type: 'boolean', default: true },
        defaultTimespan: { default: '14d' },
        displayCurrency: { default: '$' },
      },
    });
  });

  it('applies schema defaults to a previously unconfigured plugin', () => {
    const data = {};
    const validate = new Ajv({ strict: false, useDefaults: true }).compile(schema!);

    expect(validate(data)).toBe(true);
    expect(data).toEqual({
      isEnabledInListView: true,
      defaultTimespan: '14d',
      displayCurrency: '$',
    });
  });

  it('rejects unknown properties, invalid selectors, and noncanonical names', () => {
    const validate = new Ajv({ strict: false }).compile(schema!);

    expect(validate({ ...state.stored, defaultTimespan: 'forever' })).toBe(false);
    expect(validate({ ...state.stored, namespace: '../kube-system' })).toBe(false);
    expect(validate({ ...state.stored, serviceURL: 'opencost/../../secrets' })).toBe(false);
    expect(validate({ ...state.stored, unexpected: true })).toBe(false);
  });

  it('matches Kubernetes namespace and service length boundaries at runtime', () => {
    expect(isValidNamespace('a'.repeat(63))).toBe(true);
    expect(isValidNamespace('a'.repeat(64))).toBe(false);
    expect(isValidServiceReference(`${'b'.repeat(63)}:${'c'.repeat(15)}`)).toBe(true);
    expect(isValidServiceReference(`${'b'.repeat(63)}:${'c'.repeat(16)}`)).toBe(false);
  });
});

describe('OpenCost effective settings', () => {
  beforeEach(() => {
    state.calls = [];
    state.hidden.clear();
    state.disabled.clear();
    state.cluster = undefined;
    state.effective = {};
    state.stored = {};
    state.discovered = [true, 'opencost:9003', 'opencost'];
    state.validatorAvailable = true;
    state.validationCalls = 0;
    state.discoveryClusters = [];
  });

  it('uses the new Settings API and preserves boolean false', () => {
    state.cluster = 'production';
    state.effective = {
      isEnabledInListView: false,
      defaultTimespan: '7d',
      displayCurrency: '€',
    };

    expect(hasSchemaSettingsAPI()).toBe(true);
    expect(isEnabledInListView()).toBe(false);
    expect(getDisplayTimespan()).toBe('7d');
    expect(getDisplayCurrency()).toBe('€');
    expect(state.calls).toContainEqual(['@headlamp-k8s/opencost', 'displayCurrency', 'production']);
  });

  it('keeps the legacy form on hosts without schema validation', () => {
    state.validatorAvailable = false;
    expect(hasSchemaSettingsAPI()).toBe(false);
  });

  it('falls back to legacy ConfigStore values on an older host', () => {
    state.stored = {
      isEnabledInListView: false,
      defaultTimespan: '48h',
      displayCurrency: '£',
    };

    expect(isEnabledInListView()).toBe(false);
    expect(getDisplayTimespan()).toBe('48h');
    expect(getDisplayCurrency()).toBe('£');
  });

  it('passes the active cluster to effective service settings', async () => {
    state.cluster = 'production';
    state.effective = {
      namespace: 'costs',
      serviceURL: 'opencost:http-ui',
    };

    await expect(getServiceDetails()).resolves.toEqual(['costs', 'opencost:http-ui']);
    expect(state.calls).toEqual([
      ['@headlamp-k8s/opencost', 'namespace', 'production'],
      ['@headlamp-k8s/opencost', 'serviceURL', 'production'],
    ]);
  });

  it('does not build API paths from invalid values', async () => {
    state.stored = {
      namespace: 'user-namespace',
      serviceURL: 'user-service:http-ui',
    };
    state.effective = {
      namespace: '../kube-system',
      serviceURL: 'opencost/../../secrets',
    };

    expect(isValidNamespace(state.effective.namespace)).toBe(false);
    expect(isValidServiceReference(state.effective.serviceURL)).toBe(false);
    await expect(getServiceDetails('beta')).resolves.toEqual(['opencost', 'opencost:9003']);
    expect(state.discoveryClusters).toEqual(['beta']);
  });

  it('does not revive user values for hidden or disabled settings', () => {
    state.hidden.add('displayCurrency');
    state.disabled.add('isEnabledInListView');
    state.stored = { displayCurrency: '£', isEnabledInListView: false };

    expect(getDisplayCurrency()).toBe('$');
    expect(isEnabledInListView()).toBe(true);
  });
});
