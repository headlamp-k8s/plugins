/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_UCP_API_VERSION, PLUGIN_NAME } from './constants';

const state = vi.hoisted(() => ({
  effective: undefined as unknown,
  stored: undefined as unknown,
  cluster: null as string | null,
  calls: [] as Array<[string, string, string | undefined]>,
  managed: false,
  validatorAvailable: true,
  set: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ConfigStore: class {
    get() {
      return state.stored;
    }
    set(value: unknown) {
      state.set(value);
      state.stored = value;
    }
  },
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
            valid:
              typeof value.ucpApiVersion === 'string' &&
              /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])-(preview)$/.test(value.ucpApiVersion),
          })
        : undefined;
    },
  },
}));

import { getUCPApiVersion, hasSchemaSettingsAPI, isValidUCPApiVersion } from './config';

const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
  ?.settingsSchema;

describe('Radius settings schema', () => {
  it('declares the existing API version default', () => {
    expect(schema.properties.ucpApiVersion).toMatchObject({
      type: 'string',
      default: DEFAULT_UCP_API_VERSION,
    });
  });

  it('validates date-based versions and rejects unsafe or unknown values', () => {
    const validate = new Ajv({ strict: false }).compile(schema);
    expect(validate({ ucpApiVersion: DEFAULT_UCP_API_VERSION })).toBe(true);
    expect(validate({ ucpApiVersion: '2025-01-15-preview' })).toBe(true);
    expect(validate({ ucpApiVersion: '../../secrets' })).toBe(false);
    expect(validate({ ucpApiVersion: DEFAULT_UCP_API_VERSION, unexpected: true })).toBe(false);
  });
});

describe('Radius effective settings', () => {
  beforeEach(() => {
    state.effective = undefined;
    state.stored = undefined;
    state.cluster = null;
    state.calls = [];
    state.managed = false;
    state.validatorAvailable = true;
    state.set.mockReset();
    localStorage.clear();
  });

  it('reads an effective administrator or cluster value for the active cluster', () => {
    state.cluster = 'production';
    state.effective = '2025-02-01-preview';

    expect(hasSchemaSettingsAPI()).toBe(true);
    expect(getUCPApiVersion()).toBe(state.effective);
    expect(state.calls).toEqual([[PLUGIN_NAME, 'ucpApiVersion', 'production']]);
  });

  it('keeps the legacy form on hosts without schema validation', () => {
    state.validatorAvailable = false;
    expect(hasSchemaSettingsAPI()).toBe(false);
  });

  it('preserves ConfigStore values and migrates legacy localStorage once on new hosts', () => {
    state.stored = { ucpApiVersion: '2024-01-01-preview' };
    expect(getUCPApiVersion()).toBe('2024-01-01-preview');

    state.stored = undefined;
    localStorage.setItem(
      `plugin.settings.${PLUGIN_NAME}`,
      JSON.stringify({ ucpApiVersion: '2024-02-01-preview' })
    );
    expect(getUCPApiVersion()).toBe('2024-02-01-preview');
    expect(state.set).toHaveBeenCalledWith({ ucpApiVersion: '2024-02-01-preview' });
    expect(localStorage.getItem(`plugin.settings.${PLUGIN_NAME}`)).toBeNull();
    state.stored = undefined;
    expect(getUCPApiVersion()).toBe(DEFAULT_UCP_API_VERSION);
  });

  it('retains legacy localStorage fallback on old hosts', () => {
    state.validatorAvailable = false;
    localStorage.setItem(
      `plugin.settings.${PLUGIN_NAME}`,
      JSON.stringify({ ucpApiVersion: '2024-02-01-preview' })
    );

    expect(getUCPApiVersion()).toBe('2024-02-01-preview');
    expect(state.set).not.toHaveBeenCalled();
    expect(localStorage.getItem(`plugin.settings.${PLUGIN_NAME}`)).not.toBeNull();
  });

  it('fails closed when historical localStorage JSON is malformed', () => {
    localStorage.setItem(`plugin.settings.${PLUGIN_NAME}`, '{not-json');
    expect(getUCPApiVersion()).toBe(DEFAULT_UCP_API_VERSION);
  });

  it('fails closed to the current default for invalid values', () => {
    state.effective = '../../secrets';
    state.stored = { ucpApiVersion: 'invalid' };
    expect(isValidUCPApiVersion(state.effective)).toBe(false);
    expect(getUCPApiVersion()).toBe(DEFAULT_UCP_API_VERSION);
  });

  it('does not revive a legacy version for a managed empty value', () => {
    state.managed = true;
    state.stored = { ucpApiVersion: '2024-01-01-preview' };
    expect(getUCPApiVersion()).toBe(DEFAULT_UCP_API_VERSION);
  });
});
