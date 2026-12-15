/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({
  values: {} as Record<string, unknown>,
  hidden: new Set<string>(),
  disabled: new Set<string>(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    Settings: {
      get: (_plugin: string, key: string) => admin.values[key],
      isHidden: (_plugin: string, key: string, ...nested: string[]) =>
        admin.hidden.has([key, ...nested].join('.')),
      isDisabled: (_plugin: string, key: string, ...nested: string[]) =>
        admin.disabled.has([key, ...nested].join('.')),
    },
  };
});

import {
  disableMetrics,
  enableMetrics,
  getConfigStore,
  getEffectiveClusterConfig,
  getPrometheusInterval,
  isPrometheusSettingDisabled,
  isPrometheusSettingHidden,
  PLUGIN_NAME,
} from './util';

const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
  ?.settingsSchema;

describe('Prometheus settings schema', () => {
  it('declares the existing cluster defaults', () => {
    const data = { production: {} };
    const validate = new Ajv({ strict: false, useDefaults: true }).compile(schema);
    expect(validate(data)).toBe(true);
    expect(data.production).toMatchObject({
      isMetricsEnabled: true,
      autoDetect: true,
      defaultTimespan: '24h',
      defaultResolution: 'medium',
      tinkerbellJob: 'tinkerbell',
    });
  });

  it('rejects unsafe endpoints and unknown cluster values', () => {
    const validate = new Ajv({ strict: false }).compile(schema);
    expect(validate({ production: { address: '../secrets/proxy:80' } })).toBe(false);
    expect(validate({ production: { defaultResolution: 'infinite' } })).toBe(false);
    expect(validate({ production: { subPath: '../metrics' } })).toBe(false);
    expect(
      validate({
        production: {
          address: 'monitoring/prometheus:9090',
          unexpected: true,
        },
      })
    ).toBe(false);
  });
});

describe('Prometheus effective settings', () => {
  beforeEach(() => {
    admin.values = {};
    admin.hidden.clear();
    admin.disabled.clear();
    getConfigStore().set({});
  });

  it('prefers an administrator cluster value over stale user state', () => {
    admin.values.production = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
    };
    const user = {
      production: {
        isMetricsEnabled: false,
        address: 'user/prometheus:9090',
        defaultTimespan: '24h',
      },
    };

    expect(getEffectiveClusterConfig(user, 'production')).toEqual(admin.values.production);
  });

  it('does not revive user metrics state for managed values without a default', () => {
    admin.disabled.add('production');
    const user = {
      production: { isMetricsEnabled: true, address: 'user/prometheus:9090' },
    };

    expect(getEffectiveClusterConfig(user, 'production')).toBeNull();
  });

  it('enforces policy on individual cluster fields with path segments', () => {
    admin.disabled.add('production.isMetricsEnabled');
    expect(isPrometheusSettingDisabled('production', 'isMetricsEnabled')).toBe(true);
    expect(isPrometheusSettingHidden('production', 'isMetricsEnabled')).toBe(false);
  });

  it('removes only a field-managed value from stored cluster configuration', () => {
    admin.disabled.add('production.address');
    const user = {
      production: {
        autoDetect: false,
        address: 'user/prometheus:9090',
        defaultTimespan: '6h',
      },
    };

    expect(getEffectiveClusterConfig(user, 'production')).toEqual({
      autoDetect: false,
      defaultTimespan: '6h',
    });
  });

  it('rejects an invalid administrator endpoint instead of the user endpoint', () => {
    admin.values.production = { address: 'javascript:alert(1)' };
    const user = {
      production: { address: 'user/prometheus:9090', defaultTimespan: '6h' },
    };

    expect(getEffectiveClusterConfig(user, 'production')).toBeNull();
    expect(getPrometheusInterval('production')).toBe('24h');
  });

  it('rejects traversal-like managed subpaths at runtime', () => {
    admin.values.production = {
      address: 'managed/prometheus:9090',
      subPath: '../secrets',
    };
    expect(
      getEffectiveClusterConfig(
        {
          production: { address: 'user/prometheus:9090', subPath: '/metrics' },
        },
        'production'
      )
    ).toBeNull();
  });

  it('rejects invalid selectors and persisted cluster objects with the package schema', () => {
    admin.values.production = { defaultResolution: 'infinite' };
    expect(
      getEffectiveClusterConfig({ production: { address: 'user/prometheus:9090' } }, 'production')
    ).toBeNull();

    admin.values = {};
    expect(
      getEffectiveClusterConfig({ production: { autoDetect: 'true' } as never }, 'production')
    ).toBeNull();
  });

  it.each(['production', 'production.isMetricsEnabled'])(
    'does not allow metrics to be toggled when %s is managed',
    managedPath => {
      admin.disabled.add(managedPath);
      getConfigStore().set({ production: { isMetricsEnabled: false } });

      enableMetrics('production');
      expect(getConfigStore().get().production.isMetricsEnabled).toBe(false);

      getConfigStore().set({ production: { isMetricsEnabled: true } });
      disableMetrics('production');
      expect(getConfigStore().get().production.isMetricsEnabled).toBe(true);
    }
  );

  it('preserves effective endpoints and display defaults when toggling metrics', () => {
    admin.values.production = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
    };
    getConfigStore().set({ production: { isMetricsEnabled: true } });

    disableMetrics('production');
    expect(getConfigStore().get().production).toEqual({
      isMetricsEnabled: false,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
    });
  });

  it('accepts an explicitly cleared optional service address', () => {
    expect(getEffectiveClusterConfig(undefined, 'production')).toBeNull();
    admin.values.production = {
      isMetricsEnabled: true,
      autoDetect: true,
      address: '',
    };
    expect(getEffectiveClusterConfig(undefined, 'production')).toEqual(admin.values.production);
  });

  it('preserves legacy per-cluster ConfigStore behavior', () => {
    getConfigStore().set({
      production: { autoDetect: false, address: 'monitoring/prometheus:9090' },
    });
    expect(getEffectiveClusterConfig(getConfigStore().get(), 'production')).toEqual({
      autoDetect: false,
      address: 'monitoring/prometheus:9090',
    });
  });

  it('uses the exact package identity', () => {
    expect(PLUGIN_NAME).toBe('prometheus');
  });
});
