/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  values: { displayOnlyVerifiedPlugins: false } as Record<string, unknown>,
  hidden: new Set<string>(),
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
  Utils: { getCluster: () => 'production' },
  Settings: {
    get: (_plugin: string, key: string) => state.values[key],
    isHidden: vi.fn((_plugin: string, key: string) => state.hidden.has(key)),
    isDisabled: () => false,
  },
}));
vi.mock('react-redux', () => ({ useSelector: vi.fn() }));

import { getEffectivePluginCatalogConfig } from './config';

const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
  ?.settingsSchema;

beforeEach(() => {
  state.values = { displayOnlyVerifiedPlugins: false };
  state.hidden.clear();
});

describe('Plugin Catalog settings schema', () => {
  it('declares every mode with the existing enabled default', () => {
    expect(Object.keys(schema.properties)).toEqual([
      'displayOnlyOfficialPlugins',
      'displayOnlyVerifiedPlugins',
      'displayOnlyAksOptimizedPlugins',
    ]);
    for (const field of Object.values(schema.properties) as Record<string, unknown>[]) {
      expect(field).toMatchObject({ type: 'boolean', default: true });
    }
  });

  it('applies defaults and rejects invalid and unknown values', () => {
    const data = {};
    const validate = new Ajv({ strict: false, useDefaults: true }).compile(schema);
    expect(validate(data)).toBe(true);
    expect(data).toEqual({
      displayOnlyOfficialPlugins: true,
      displayOnlyVerifiedPlugins: true,
      displayOnlyAksOptimizedPlugins: true,
    });
    expect(validate({ displayOnlyOfficialPlugins: 'false' })).toBe(false);
    expect(validate({ displayOnlyOfficialPlugins: true, unexpected: true })).toBe(false);
  });

  it('uses effective values without replacing unrelated user fields', () => {
    const config = getEffectivePluginCatalogConfig({
      displayOnlyOfficialPlugins: true,
      displayOnlyVerifiedPlugins: true,
    });
    expect(config.displayOnlyOfficialPlugins).toBe(true);
    expect(config.displayOnlyVerifiedPlugins).toBe(false);
  });

  it('does not revive user values for managed empty filters', () => {
    state.hidden.add('displayOnlyOfficialPlugins');
    expect(
      getEffectivePluginCatalogConfig({
        displayOnlyOfficialPlugins: false,
      })
    ).not.toHaveProperty('displayOnlyOfficialPlugins');
  });

  it('does not use stale user state after an invalid effective value', () => {
    state.values.displayOnlyOfficialPlugins = 'false';
    expect(
      getEffectivePluginCatalogConfig({
        displayOnlyOfficialPlugins: true,
      })
    ).not.toHaveProperty('displayOnlyOfficialPlugins');
  });
});
