/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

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
    get: (_plugin: string, key: string) =>
      key === 'displayOnlyVerifiedPlugins' ? false : undefined,
    isHidden: vi.fn(() => false),
    isDisabled: () => false,
  },
}));
vi.mock('react-redux', () => ({ useSelector: vi.fn() }));

import { getEffectivePluginCatalogConfig } from './config';

const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
  ?.settingsSchema;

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
    const settings = (
      HeadlampPlugin as typeof HeadlampPlugin & {
        Settings: { isHidden: ReturnType<typeof vi.fn> };
      }
    ).Settings;
    vi.mocked(settings.isHidden).mockImplementation(
      (_plugin: string, key: string) => key === 'displayOnlyOfficialPlugins'
    );
    expect(
      getEffectivePluginCatalogConfig({
        displayOnlyOfficialPlugins: false,
      })
    ).not.toHaveProperty('displayOnlyOfficialPlugins');
  });
});
