/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  effective: undefined as unknown,
  stored: undefined as unknown,
  hidden: false,
  disabled: false,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ConfigStore: class {
    get() {
      return state.stored;
    }
    useConfig() {
      return () => state.stored;
    }
  },
  Utils: { getCluster: () => 'production' },
  Settings: {
    get: () => state.effective,
    isHidden: () => state.hidden,
    isDisabled: () => state.disabled,
    validateForPlugin: (_plugin: string, value: Record<string, unknown>) => ({
      settings: value,
      errors: [],
      valid: typeof value.showOnlyVerified === 'boolean' && Object.keys(value).length === 1,
    }),
  },
}));
vi.mock('react-redux', () => ({ useSelector: vi.fn() }));

import { getShowOnlyVerified, isVerifiedSettingDisabled, isVerifiedSettingHidden } from './config';

const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
  ?.settingsSchema;

describe('App Catalog settings schema', () => {
  it('declares the existing verified-only default', () => {
    expect(schema.properties.showOnlyVerified).toMatchObject({
      type: 'boolean',
      default: true,
    });
  });

  it('declares strict boolean validation', () => {
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: { showOnlyVerified: { type: 'boolean', default: true } },
    });
  });
});

describe('App Catalog effective settings', () => {
  beforeEach(() => {
    state.effective = undefined;
    state.stored = undefined;
    state.hidden = false;
    state.disabled = false;
  });

  it('preserves administrator false and legacy user true', () => {
    state.effective = false;
    state.stored = { showOnlyVerified: true };
    expect(getShowOnlyVerified()).toBe(false);

    state.effective = undefined;
    expect(getShowOnlyVerified()).toBe(true);
    expect(getShowOnlyVerified({})).toBe(true);
  });

  it('exposes hidden and disabled administrator modes', () => {
    state.hidden = true;
    state.disabled = true;
    expect(isVerifiedSettingHidden()).toBe(true);
    expect(isVerifiedSettingDisabled()).toBe(true);
  });

  it('does not revive a legacy false value for a managed empty setting', () => {
    state.stored = { showOnlyVerified: false };
    state.hidden = true;
    expect(getShowOnlyVerified()).toBe(true);
  });

  it('rejects invalid administrator and persisted values without coercion', () => {
    state.effective = 'false';
    state.stored = { showOnlyVerified: false };
    expect(getShowOnlyVerified()).toBe(true);

    state.effective = undefined;
    expect(getShowOnlyVerified({ showOnlyVerified: 'false' } as never)).toBe(true);
  });
});
