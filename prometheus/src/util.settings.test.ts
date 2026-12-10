/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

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
      isHidden: (_plugin: string, key: string) => admin.hidden.has(key),
      isDisabled: (_plugin: string, key: string) => admin.disabled.has(key),
      validateForPlugin: (_plugin: string, value: Record<string, unknown>) => {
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
                key === 'tinkerbellJob' &&
                typeof candidate === 'string' &&
                candidate.length > 0 &&
                candidate.length <= 255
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

  it('accepts a trailing slash on a safe Prometheus subpath', () => {
    const pattern = new RegExp(schema.definitions.clusterConfig.properties.subPath.pattern);
    expect(pattern.test('/prometheus/')).toBe(true);
    expect(pattern.test('../prometheus/')).toBe(false);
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

  it('does not allow managed metrics to be toggled through the runtime API', () => {
    admin.disabled.add('production');
    getConfigStore().set({ production: { isMetricsEnabled: false } });

    enableMetrics('production');
    expect(getConfigStore().get().production.isMetricsEnabled).toBe(false);

    getConfigStore().set({ production: { isMetricsEnabled: true } });
    disableMetrics('production');
    expect(getConfigStore().get().production.isMetricsEnabled).toBe(true);
  });

  it('preserves effective endpoints and display defaults when toggling metrics', () => {
    admin.values.production = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
      tinkerbellJob: 'tinkerbell',
    };
    getConfigStore().set({ production: { isMetricsEnabled: true } });

    disableMetrics('production');
    expect(getConfigStore().get().production).toEqual({
      isMetricsEnabled: false,
      autoDetect: false,
      address: 'managed/prometheus:9090',
      defaultTimespan: '6h',
      defaultResolution: 'high',
      tinkerbellJob: 'tinkerbell',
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
