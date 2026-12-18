/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAllAvailableTools } from '@headlamp-k8s/ai-common/tools/catalog/toolDefinitions';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  values: {} as Record<string, unknown>,
  sources: {} as Record<string, string>,
  hidden: new Set<string>(),
  disabled: new Set<string>(),
  validatorAvailable: true,
  validatedAvailable: false,
  validatedCandidates: [] as unknown[],
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  Utils: { getCluster: () => 'production' },
  Settings: {
    get: (_plugin: string, key: string) => state.values[key],
    getSource: (_plugin: string, key: string) => state.sources[key] ?? 'default',
    isHidden: (_plugin: string, key: string) => state.hidden.has(key),
    isDisabled: (_plugin: string, key: string) => state.disabled.has(key),
    validateForPlugin: (_plugin: string, value: Record<string, unknown>) => {
      if (!state.validatorAvailable) return undefined;
      const valid = Object.entries(value).every(([key, candidate]) => {
        if (key === 'previewEnabled' || key === 'proactiveDiagnosisEnabled') {
          return typeof candidate === 'boolean';
        }
        if (key === 'enabledTools') {
          return Array.isArray(candidate) && candidate.every(item => typeof item === 'string');
        }
        if (key === 'holmesPort') {
          return (
            typeof candidate === 'number' &&
            Number.isInteger(candidate) &&
            candidate >= 1 &&
            candidate <= 65535
          );
        }
        return (
          typeof candidate === 'string' &&
          /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(candidate) &&
          candidate.length <= 63
        );
      });
      return valid
        ? {
            valid: true as const,
            settings: {
              previewEnabled: true,
              proactiveDiagnosisEnabled: false,
              holmesNamespace: 'default',
              holmesServiceName: 'holmesgpt-holmes',
              holmesPort: 80,
              ...value,
            },
            errors: [] as [],
          }
        : { valid: false as const, settings: value, errors: [] };
    },
    getValidated: (_plugin: string, options: { candidate?: Record<string, unknown> }) => {
      if (!state.validatedAvailable) return undefined;
      state.validatedCandidates.push(options.candidate);
      const candidate = options.candidate ?? {};
      const valid = Object.entries(candidate).every(([key, value]) => {
        if (key === 'previewEnabled' || key === 'proactiveDiagnosisEnabled') {
          return typeof value === 'boolean';
        }
        if (key === 'enabledTools') {
          return Array.isArray(value) && value.every(item => typeof item === 'string');
        }
        if (key === 'holmesPort') {
          return (
            typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 65535
          );
        }
        return (
          typeof value === 'string' &&
          value.length <= 63 &&
          /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(value)
        );
      });
      return valid
        ? {
            valid: true as const,
            value: {
              previewEnabled: true,
              proactiveDiagnosisEnabled: false,
              holmesNamespace: 'default',
              holmesServiceName: 'holmesgpt-holmes',
              holmesPort: 80,
              ...candidate,
            },
            errors: [] as [],
          }
        : { valid: false as const, errors: [] as [] };
    },
  },
}));

import {
  getEffectivePluginConfig,
  getManagedSetting,
  isManagedSettingDisabled,
  isManagedSettingHidden,
} from './settings';

const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
  .settingsSchema;

describe('AI Assistant settings schema', () => {
  it('declares only administrator-safe, non-secret settings', () => {
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: {
        previewEnabled: { type: 'boolean', default: true },
        proactiveDiagnosisEnabled: { type: 'boolean', default: false },
        holmesPort: { type: 'integer', minimum: 1, maximum: 65535, default: 80 },
      },
    });
    for (const sensitive of ['providers', 'mcpConfig', 'skills', 'devOptions', 'testMode']) {
      expect(schema.properties).not.toHaveProperty(sensitive);
    }
  });

  it('declares established Holmes defaults and canonical Kubernetes names', () => {
    expect(schema.properties.holmesNamespace).toMatchObject({
      default: 'default',
      maxLength: 63,
    });
    expect(schema.properties.holmesServiceName).toMatchObject({
      default: 'holmesgpt-holmes',
      maxLength: 63,
    });
    expect(schema.properties.holmesNamespace.pattern).toBe(
      schema.properties.holmesServiceName.pattern
    );
  });
});

describe('AI Assistant effective settings', () => {
  beforeEach(() => {
    state.values = {};
    state.sources = {};
    state.hidden.clear();
    state.disabled.clear();
    state.validatorAvailable = true;
    state.validatedAvailable = false;
    state.validatedCandidates = [];
  });

  it('preserves established defaults and an unconfigured tools setting', () => {
    expect(getEffectivePluginConfig({})).toMatchObject({
      previewEnabled: true,
      proactiveDiagnosisEnabled: false,
      holmesNamespace: 'default',
      holmesServiceName: 'holmesgpt-holmes',
      holmesPort: 80,
    });
    expect(getEffectivePluginConfig({}).enabledTools).toBeUndefined();
  });

  it('preserves valid user and administrator values', () => {
    state.values.previewEnabled = false;
    state.values.holmesPort = 65535;
    expect(
      getEffectivePluginConfig({
        previewEnabled: true,
        proactiveDiagnosisEnabled: true,
        holmesPort: 8080,
      })
    ).toMatchObject({
      previewEnabled: false,
      proactiveDiagnosisEnabled: true,
      holmesPort: 65535,
    });
  });

  it('uses the registered package schema through the ergonomic API', () => {
    state.validatedAvailable = true;
    state.values = {
      previewEnabled: false,
      proactiveDiagnosisEnabled: true,
      holmesPort: 8443,
    };
    expect(getEffectivePluginConfig({ previewEnabled: true })).toMatchObject(state.values);
    expect(state.validatedCandidates[0]).not.toHaveProperty('providers');
    expect(state.validatedCandidates[0]).not.toHaveProperty('skills');
  });

  it('validates only managed values when plugin-owned state contains providers and skills', () => {
    state.validatedAvailable = true;
    state.values.previewEnabled = false;
    const config = {
      providers: [{ providerId: 'example' }],
      skills: { sources: [] },
      previewEnabled: true,
    } as never;

    expect(getEffectivePluginConfig(config).previewEnabled).toBe(false);
    expect(state.validatedCandidates[0]).toEqual(
      expect.objectContaining({ previewEnabled: false })
    );
    expect(state.validatedCandidates[0]).not.toHaveProperty('providers');
    expect(state.validatedCandidates[0]).not.toHaveProperty('skills');
  });

  it('migrates the legacy enabled-tool map to the schema array', () => {
    state.sources.enabledTools = 'user';
    const catalogIds = getAllAvailableTools().map(tool => tool.id);
    const disabledId = catalogIds[0];
    const enabledTools = getEffectivePluginConfig({
      enabledTools: { [disabledId]: false, 'legacy-mcp-tool': true },
    }).enabledTools;
    expect(enabledTools).toEqual([...catalogIds.slice(1), 'legacy-mcp-tool']);
  });

  it('preserves partial legacy map semantics on old hosts without schema validation', () => {
    state.validatorAvailable = false;
    const catalogIds = getAllAvailableTools().map(tool => tool.id);
    const disabledId = catalogIds[0];
    expect(
      getManagedSetting('enabledTools', {
        enabledTools: { [disabledId]: false },
      })
    ).toEqual(catalogIds.slice(1));
  });

  it('does not migrate invalid managed enabled-tool maps into administrator arrays', () => {
    state.validatedAvailable = true;
    state.sources.enabledTools = 'disabled';
    state.disabled.add('enabledTools');
    state.values.enabledTools = {};

    expect(getManagedSetting('enabledTools', { enabledTools: ['kubectl_apply'] })).toEqual([]);
  });

  it('validates fields independently when one persisted managed value is invalid', () => {
    state.validatedAvailable = true;
    state.values.previewEnabled = false;
    state.values.holmesPort = 0;
    state.sources.previewEnabled = 'disabled';
    state.sources.holmesPort = 'user';
    state.disabled.add('previewEnabled');

    expect(
      getEffectivePluginConfig({
        previewEnabled: true,
        holmesPort: 0,
      })
    ).toMatchObject({
      previewEnabled: false,
      holmesPort: 80,
    });
  });

  it('validates the effective managed snapshot only once on the valid path', () => {
    state.validatedAvailable = true;
    state.values.previewEnabled = false;
    state.values.holmesPort = 8443;

    getEffectivePluginConfig({});

    expect(state.validatedCandidates).toHaveLength(1);
  });

  it.each([0, 65536, 80.5, '80'])('rejects invalid administrator port %j', port => {
    state.values.holmesPort = port;
    expect(getManagedSetting('holmesPort', { holmesPort: 8080 })).toBe(80);
  });

  it.each([1, 65535])('accepts boundary administrator port %j', port => {
    state.values.holmesPort = port;
    expect(getManagedSetting('holmesPort', {})).toBe(port);
  });

  it('fails closed to defaults for invalid persisted values', () => {
    expect(
      getEffectivePluginConfig({
        previewEnabled: 'false' as never,
        holmesNamespace: '../secrets' as never,
        holmesPort: 0,
      })
    ).toMatchObject({
      previewEnabled: true,
      holmesNamespace: 'default',
      holmesPort: 80,
    });
  });

  it('does not revive stale values for managed-empty settings', () => {
    state.hidden.add('previewEnabled');
    state.disabled.add('enabledTools');
    expect(
      getEffectivePluginConfig({
        previewEnabled: false,
        enabledTools: ['kubectl_apply'],
      })
    ).toMatchObject({
      previewEnabled: true,
      enabledTools: [],
    });
  });

  it('reports hidden and disabled administrator controls', () => {
    state.hidden.add('holmesNamespace');
    state.disabled.add('holmesPort');
    expect(isManagedSettingHidden('holmesNamespace')).toBe(true);
    expect(isManagedSettingDisabled('holmesPort')).toBe(true);
  });
});
