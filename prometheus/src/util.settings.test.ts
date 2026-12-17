/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({
  values: {} as Record<string, unknown>,
  hidden: new Set<string>(),
  disabled: new Set<string>(),
  validations: 0,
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
      validateForPlugin: (_plugin: string, value: Record<string, unknown>) => {
        admin.validations++;
        const configs = Object.values(value);
        const valid =
          configs.length === 1 &&
          configs.every(config => {
            if (typeof config !== 'object' || config === null || Array.isArray(config))
              return false;
            const record = config as Record<string, unknown>;
            return Object.entries(record).every(([key, candidate]) => {
              if (key === 'autoDetect' || key === 'isMetricsEnabled') {
                return typeof candidate === 'boolean';
              }
              if (key === 'address') {
                return (
                  typeof candidate === 'string' &&
                  (candidate === '' ||
                    /^[a-z0-9]([-a-z0-9]*[a-z0-9])?\/[a-z0-9]([-a-z0-9.]*[a-z0-9])?:\d+$/.test(
                      candidate
                    ))
                );
              }
              if (key === 'subPath') {
                return (
                  typeof candidate === 'string' &&
                  !candidate.split('/').some(segment => segment === '..')
                );
              }
              if (key === 'defaultTimespan') {
                return [
                  '10m',
                  '30m',
                  '1h',
                  '3h',
                  '6h',
                  '12h',
                  '24h',
                  '48h',
                  'today',
                  'yesterday',
                  'week',
                  'lastweek',
                  '7d',
                  '14d',
                ].includes(candidate as string);
              }
              if (key === 'defaultResolution') {
                return ['low', 'medium', 'high', '10s', '30s', '1m', '5m', '15m', '1h'].includes(
                  candidate as string
                );
              }
              return (
                key === 'tinkerbellJob' && typeof candidate === 'string' && candidate.length <= 255
              );
            });
          });
        if (!valid) return { valid: false, settings: value, errors: [] };
        return {
          valid: true,
          settings: Object.fromEntries(
            Object.entries(value).map(([cluster, config]) => [
              cluster,
              {
                isMetricsEnabled: true,
                autoDetect: true,
                defaultTimespan: '24h',
                defaultResolution: 'medium',
                tinkerbellJob: 'tinkerbell',
                ...(config as Record<string, unknown>),
              },
            ])
          ),
          errors: [],
        };
      },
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
    expect(schema.definitions.clusterConfig).toMatchObject({
      additionalProperties: false,
      properties: {
        isMetricsEnabled: { default: true },
        autoDetect: { default: true },
        defaultTimespan: { default: '24h' },
        defaultResolution: { default: 'medium' },
        tinkerbellJob: { default: 'tinkerbell' },
      },
    });
  });

  it('declares strict endpoint, selector, and unknown-field constraints', () => {
    expect(schema.definitions.clusterConfig.properties.address).toHaveProperty('pattern');
    expect(schema.definitions.clusterConfig.properties.subPath).toHaveProperty('pattern');
    expect(schema.definitions.clusterConfig.properties.defaultResolution).toHaveProperty('enum');
    expect(schema.definitions.clusterConfig.additionalProperties).toBe(false);
  });

  it('allows an empty Tinkerbell scrape job for the established blank state', () => {
    expect(
      new RegExp(schema.definitions.clusterConfig.properties.tinkerbellJob.pattern ?? '.*').test('')
    ).toBe(true);
    expect(schema.definitions.clusterConfig.properties.tinkerbellJob.minLength).toBeUndefined();
  });

  it('accepts a trailing slash on a safe Prometheus subpath and rejects traversal or delimiters', () => {
    const pattern = new RegExp(schema.definitions.clusterConfig.properties.subPath.pattern);
    expect(pattern.test('')).toBe(true);
    expect(pattern.test('/')).toBe(true);
    expect(pattern.test('/prometheus/')).toBe(true);
    expect(pattern.test('prometheus/v1.2_~-a')).toBe(true);
    expect(pattern.test('.')).toBe(true);
    expect(pattern.test('.a/b./...')).toBe(true);
    expect(pattern.test('..')).toBe(false);
    expect(pattern.test('../prometheus/')).toBe(false);
    expect(pattern.test('/prometheus/..')).toBe(false);
    expect(pattern.test('/%2e%2e/secret')).toBe(false);
    expect(pattern.test('/prometheus?query=1')).toBe(false);
    expect(pattern.test('/prometheus#frag')).toBe(false);
    expect(pattern.test('/prometheus\\admin')).toBe(false);
  });

  it('rejects percent-encoded traversal and query/fragment delimiters in fallback validation', () => {
    const origValidate = (HeadlampPlugin as any).Settings.validateForPlugin;
    (HeadlampPlugin as any).Settings.validateForPlugin = undefined;
    try {
      for (const badSubPath of [
        '../prometheus',
        '/%2e%2e/secrets',
        '/prometheus?foo=bar',
        '/prometheus#frag',
        '/prometheus\\evil',
      ]) {
        expect(
          getEffectiveClusterConfig(
            {
              production: {
                autoDetect: false,
                address: 'monitoring/prom:9090',
                subPath: badSubPath,
              },
            },
            'production'
          )
        ).toBeNull();
      }
      expect(
        getEffectiveClusterConfig(
          {
            production: {
              autoDetect: false,
              address: 'monitoring/prom:9090',
              subPath: '/prometheus/',
            },
          },
          'production'
        )
      ).toMatchObject({ subPath: '/prometheus/' });
    } finally {
      (HeadlampPlugin as any).Settings.validateForPlugin = origValidate;
    }
  });
});

describe('Prometheus effective settings', () => {
  beforeEach(() => {
    admin.values = {};
    admin.hidden.clear();
    admin.disabled.clear();
    admin.validations = 0;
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

    expect(getEffectiveClusterConfig(user, 'production')).toEqual({
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'medium',
      tinkerbellJob: 'tinkerbell',
    });
  });

  it('returns normalized cluster defaults from the Headlamp validator', () => {
    admin.values.production = { autoDetect: true };
    expect(getEffectiveClusterConfig(undefined, 'production')).toMatchObject({
      isMetricsEnabled: true,
      autoDetect: true,
      defaultTimespan: '24h',
      defaultResolution: 'medium',
    });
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

  it('does not restore schema defaults for absent managed fields', () => {
    admin.values.production = { autoDetect: false };
    admin.disabled.add('production.defaultResolution');

    expect(getEffectiveClusterConfig({}, 'production')).toEqual({
      autoDetect: false,
      isMetricsEnabled: true,
      defaultTimespan: '24h',
      tinkerbellJob: 'tinkerbell',
    });
  });

  it('drops an invalid administrator endpoint without falling back to the user endpoint', () => {
    admin.values.production = { address: 'javascript:alert(1)' };
    const user = {
      production: { address: 'user/prometheus:9090', defaultTimespan: '6h' },
    };

    expect(getEffectiveClusterConfig(user, 'production')).not.toHaveProperty('address');
    expect(getPrometheusInterval('production')).toBe('24h');
  });

  it('keeps valid administrator-locked fields when another field is invalid', () => {
    admin.values.production = {
      autoDetect: false,
      address: '-user/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
    };
    admin.disabled.add('production.defaultTimespan');
    admin.disabled.add('production.defaultResolution');

    expect(getEffectiveClusterConfig({}, 'production')).toEqual({
      isMetricsEnabled: true,
      autoDetect: false,
      defaultTimespan: '6h',
      defaultResolution: 'high',
      tinkerbellJob: 'tinkerbell',
    });
  });

  it('does not restore a schema default for an invalid managed field', () => {
    admin.values.production = { autoDetect: false, defaultResolution: 'infinite' };
    admin.disabled.add('production.defaultResolution');

    expect(getEffectiveClusterConfig({}, 'production')).not.toHaveProperty('defaultResolution');
  });

  it('rejects traversal-like managed subpaths at runtime', () => {
    admin.values.production = {
      address: 'managed/prometheus:9090',
      subPath: '../secrets',
    };
    const effective = getEffectiveClusterConfig(
      {
        production: { address: 'user/prometheus:9090', subPath: '/metrics' },
      },
      'production'
    );
    expect(effective).not.toHaveProperty('subPath');
    expect(effective?.address).toBe('managed/prometheus:9090');
  });

  it('rejects invalid selectors and persisted cluster objects with the package schema', () => {
    admin.values.production = { defaultResolution: 'infinite' };
    expect(
      getEffectiveClusterConfig({ production: { address: 'user/prometheus:9090' } }, 'production')
        ?.defaultResolution
    ).toBe('medium');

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

  it('does not copy administrator defaults into user storage when toggling metrics', () => {
    admin.values.production = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
      tinkerbellJob: 'tinkerbell',
    };
    getConfigStore().set({ production: { isMetricsEnabled: true, defaultTimespan: '1h' } });

    disableMetrics('production');
    expect(getConfigStore().get().production).toEqual({
      isMetricsEnabled: false,
      defaultTimespan: '1h',
    });

    getConfigStore().set({});
    enableMetrics('production');
    expect(getConfigStore().get().production).toEqual({ isMetricsEnabled: true });
  });

  it('removes hidden or disabled fields from the stored entry when toggling metrics', () => {
    admin.hidden.add('production.address');
    admin.disabled.add('production.defaultTimespan');
    getConfigStore().set({
      production: {
        isMetricsEnabled: false,
        address: 'user/prometheus:9090',
        defaultTimespan: '6h',
        defaultResolution: 'high',
      },
    });

    enableMetrics('production');
    expect(getConfigStore().get().production).toEqual({
      isMetricsEnabled: true,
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
    expect(getEffectiveClusterConfig(undefined, 'production')).toMatchObject(
      admin.values.production as Record<string, unknown>
    );
  });

  it('preserves an empty Tinkerbell scrape job without rejecting the cluster', () => {
    admin.values.production = {
      autoDetect: true,
      isMetricsEnabled: true,
      tinkerbellJob: '',
    };
    expect(getEffectiveClusterConfig(undefined, 'production')).toMatchObject({
      tinkerbellJob: '',
      autoDetect: true,
    });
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

  it('validates effective and stored cluster branches only once', () => {
    admin.values.production = { autoDetect: true, address: 'managed/prometheus:9090' };
    expect(getEffectiveClusterConfig(undefined, 'production')).not.toBeNull();
    expect(admin.validations).toBe(1);

    admin.values = {};
    admin.validations = 0;
    expect(
      getEffectiveClusterConfig(
        { production: { autoDetect: false, address: 'stored/prometheus:9090' } },
        'production'
      )
    ).not.toBeNull();
    expect(admin.validations).toBe(1);
  });

  it('uses the exact package identity', () => {
    expect(PLUGIN_NAME).toBe('prometheus');
  });
});
