/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  values: {} as Record<string, unknown>,
  hidden: new Set<string>(),
  disabled: new Set<string>(),
  validatorAvailable: true,
  validatedAvailable: false,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  Utils: { getCluster: () => 'production' },
  Settings: {
    get: (_plugin: string, key: string) => state.values[key],
    isHidden: (_plugin: string, key: string) => state.hidden.has(key),
    isDisabled: (_plugin: string, key: string) => state.disabled.has(key),
    validateForPlugin: (_plugin: string, value: Record<string, unknown>) => {
      if (!state.validatorAvailable) return undefined;
      const [key, candidate] = Object.entries(value)[0] ?? [];
      let valid = false;
      if (key === 'previewEnabled' || key === 'proactiveDiagnosisEnabled') {
        valid = typeof candidate === 'boolean';
      } else if (key === 'enabledTools') {
        valid = Array.isArray(candidate) && candidate.every(item => typeof item === 'string');
      } else if (key === 'holmesPort') {
        valid =
          typeof candidate === 'number' &&
          Number.isInteger(candidate) &&
          candidate >= 1 &&
          candidate <= 65535;
      } else {
        valid =
          typeof candidate === 'string' &&
          /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(candidate) &&
          candidate.length <= 63;
      }
      return valid
        ? { valid: true as const, settings: value, errors: [] as [] }
        : { valid: false as const, settings: value, errors: [] };
    },
    getValidated: (_plugin: string, options: { candidate?: Record<string, unknown> }) => {
      if (!state.validatedAvailable) return undefined;
      const candidate = options.candidate ?? {};
      expect(candidate).not.toHaveProperty('providers');
      expect(candidate).not.toHaveProperty('skills');
      return { valid: true as const, value: { ...candidate, ...state.values }, errors: [] as [] };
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
    state.hidden.clear();
    state.disabled.clear();
    state.validatorAvailable = true;
    state.validatedAvailable = false;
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
    expect(
      getEffectivePluginConfig({
        previewEnabled: true,
        providers: [{ providerId: 'openai', config: { apiKey: 'secret' } }],
        skills: {
          sources: [],
          disabledSkills: [],
          maxSkillSizeBytes: 1024,
          maxTotalSkillSizeBytes: 2048,
        },
      })
    ).toMatchObject(state.values);
  });

  it('migrates the legacy enabled-tool map to the schema array', () => {
    expect(
      getEffectivePluginConfig({
        enabledTools: { kubernetes: true, disabled: false },
      }).enabledTools
    ).toEqual(['kubernetes_api_request', 'kubernetes']);
  });

  it('preserves absent-entry enablement from legacy partial tool maps', () => {
    expect(
      getEffectivePluginConfig({
        enabledTools: { custom_mcp_tool: false },
      }).enabledTools
    ).toEqual(['kubernetes_api_request']);
    expect(
      getEffectivePluginConfig({
        enabledTools: { kubernetes_api_request: false },
      }).enabledTools
    ).toEqual([]);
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
