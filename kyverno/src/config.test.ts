/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  effective: undefined as unknown,
  cluster: null as string | null,
  calls: [] as Array<[string, string, string | undefined]>,
  managed: false,
  validatorAvailable: true,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ConfigStore: class {
    get() {
      return undefined;
    }
    useConfig() {
      return () => undefined;
    }
  },
  K8s: { useCluster: () => state.cluster },
  Utils: { getCluster: () => state.cluster },
  Settings: {
    get: (plugin: string, key: string, cluster?: string) => {
      state.calls.push([plugin, key, cluster]);
      return state.effective;
    },
    isHidden: () => state.managed,
    isDisabled: () => false,
    get validateForPlugin() {
      return state.validatorAvailable
        ? (_plugin: string, value: Record<string, unknown>) => ({
            settings: value,
            errors: [],
            valid: typeof value.policyEngineHealthEnabled === 'boolean',
          })
        : undefined;
    },
  },
}));

vi.mock('react-redux', () => ({ useSelector: vi.fn() }));

import { hasSchemaSettingsAPI, isPolicyEngineHealthEnabled, PLUGIN_NAME } from './config';

const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
  ?.settingsSchema;

describe('Kyverno settings schema', () => {
  it('declares the generated toggle and existing default', () => {
    expect(schema.properties.policyEngineHealthEnabled).toMatchObject({
      type: 'boolean',
      default: false,
    });
  });

  it('applies defaults and rejects invalid values and unknown keys', () => {
    const data = {};
    const validate = new Ajv({ strict: false, useDefaults: true }).compile(schema);
    expect(validate(data)).toBe(true);
    expect(data).toEqual({ policyEngineHealthEnabled: false });
    expect(validate({ policyEngineHealthEnabled: 'true' })).toBe(false);
    expect(validate({ policyEngineHealthEnabled: true, unexpected: true })).toBe(false);
  });
});

describe('Kyverno effective settings', () => {
  beforeEach(() => {
    state.effective = undefined;
    state.cluster = null;
    state.calls = [];
    state.managed = false;
    state.validatorAvailable = true;
  });

  it('reads the active cluster and preserves false administrator values', () => {
    state.cluster = 'production';
    state.effective = false;

    expect(hasSchemaSettingsAPI()).toBe(true);
    expect(isPolicyEngineHealthEnabled({ policyEngineHealthEnabled: true })).toBe(false);
    expect(state.calls).toEqual([[PLUGIN_NAME, 'policyEngineHealthEnabled', 'production']]);
  });

  it('keeps the legacy form on hosts without schema validation', () => {
    state.validatorAvailable = false;
    expect(hasSchemaSettingsAPI()).toBe(false);
  });

  it('falls back to legacy user settings', () => {
    expect(isPolicyEngineHealthEnabled({ policyEngineHealthEnabled: true })).toBe(true);
    expect(isPolicyEngineHealthEnabled({ policyEngineHealthEnabled: false })).toBe(false);
    expect(isPolicyEngineHealthEnabled(undefined)).toBe(false);
  });

  it('rejects invalid effective values instead of coercing user truthiness', () => {
    state.effective = 'true';
    expect(isPolicyEngineHealthEnabled({ policyEngineHealthEnabled: true })).toBe(false);
  });

  it('does not revive a legacy true value for a managed empty setting', () => {
    state.managed = true;
    expect(isPolicyEngineHealthEnabled({ policyEngineHealthEnabled: true })).toBe(false);
  });
});
