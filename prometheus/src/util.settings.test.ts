/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import * as HeadlampPlugin from '@kinvolk/headlamp-plugin/lib';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const missingSchema = 'Plugin "prometheus" does not declare headlamp.settingsSchema';
const admin = vi.hoisted(() => ({
  values: {} as Record<string, unknown>,
  hidden: new Set<string>(),
  disabled: new Set<string>(),
  validations: 0,
  schemaError: null as string | null,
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
        if (admin.schemaError) {
          return { valid: false, errors: [{ keyword: 'schema', message: admin.schemaError }] };
        }
        const configs = Object.values(value);
        const valid =
          configs.length === 1 &&
          configs.every(config => {
            if (typeof config !== 'object' || config === null || Array.isArray(config))
              return false;
            const record = config as Record<string, unknown>;
            return Object.entries(record).every(([key, candidate]) => {
              if (
                key === 'autoDetect' ||
                key === 'isMetricsEnabled' ||
                key === 'namespaceQueryParam'
              ) {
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
                Array.from(candidate).length <= 255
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
                namespaceQueryParam: false,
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

import * as request from './request';
import {
  disableMetrics,
  enableMetrics,
  getConfigStore,
  getEditableClusterConfig,
  getEffectiveClusterConfig,
  getPrometheusInterval,
  getPrometheusPrefix,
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
        namespaceQueryParam: { type: 'boolean', default: false },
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

  it('validates the Tinkerbell job type and 255-character limit when the host has no schema', () => {
    admin.schemaError = missingSchema;
    try {
      for (const value of ['', 'a'.repeat(255), '\u{1F680}'.repeat(255)]) {
        admin.values = {};
        expect(
          getEffectiveClusterConfig({ production: { tinkerbellJob: value } }, 'production')
        ).toEqual({ tinkerbellJob: value });
        admin.values.production = { tinkerbellJob: value };
        expect(getEffectiveClusterConfig(undefined, 'production')).toMatchObject({
          tinkerbellJob: value,
        });
      }

      for (const value of [null, 42, {}, [], 'a'.repeat(256), '\u{1F680}'.repeat(256)]) {
        admin.values = {};
        expect(
          getEffectiveClusterConfig({ production: { tinkerbellJob: value as never } }, 'production')
        ).toBeNull();
        admin.values.production = { tinkerbellJob: value };
        expect(getEffectiveClusterConfig(undefined, 'production')).toBeNull();
      }
    } finally {
      admin.schemaError = null;
      admin.values = {};
    }
  });
});

describe('Prometheus effective settings', () => {
  beforeEach(() => {
    admin.values = {};
    admin.hidden.clear();
    admin.disabled.clear();
    admin.validations = 0;
    admin.schemaError = null;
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
      namespaceQueryParam: false,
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

  it('applies manifest defaults to effective settings but not drafts without a host schema', () => {
    admin.schemaError = missingSchema;
    const partial = { autoDetect: false };
    expect(getEffectiveClusterConfig({ production: partial }, 'production')).toEqual(partial);

    admin.values.production = partial;
    expect(getEffectiveClusterConfig(undefined, 'production')).toEqual({
      autoDetect: false,
      isMetricsEnabled: true,
      defaultTimespan: '24h',
      defaultResolution: 'medium',
      namespaceQueryParam: false,
      tinkerbellJob: 'tinkerbell',
    });
  });

  it.each([
    { shape: 'an array', config: [] },
    { shape: 'a non-boolean namespace setting', config: { namespaceQueryParam: 'false' } },
    { shape: 'an object with unknown fields', config: { autoDetect: false, unexpected: true } },
  ])('rejects $shape when the host has no schema', ({ config }) => {
    admin.schemaError = missingSchema;
    expect(getEffectiveClusterConfig({ production: config as never }, 'production')).toBeNull();

    admin.values.production = config;
    expect(getEffectiveClusterConfig(undefined, 'production')).toBeNull();
  });

  it('rejects host-rejected settings when the schema fails to compile', () => {
    admin.schemaError = 'Invalid plugin settings schema';
    const user = { production: { isMetricsEnabled: true } };
    expect(getEffectiveClusterConfig(user, 'production')).toBeNull();

    admin.values.production = { isMetricsEnabled: true };
    expect(getEffectiveClusterConfig(user, 'production')).toBeNull();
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

  it.each([null, missingSchema])(
    'does not restore defaults for absent managed fields (schema error: %s)',
    schemaError => {
      admin.schemaError = schemaError;
      admin.values.production = { autoDetect: false };
      admin.disabled.add('production.defaultResolution');

      expect(getEffectiveClusterConfig({}, 'production')).toEqual({
        autoDetect: false,
        isMetricsEnabled: true,
        defaultTimespan: '24h',
        namespaceQueryParam: false,
        tinkerbellJob: 'tinkerbell',
      });
    }
  );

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

  it.each([null, missingSchema])(
    'keeps inherited defaults live across metrics toggles (schema error: %s)',
    schemaError => {
      admin.schemaError = schemaError;
      const user = { autoDetect: false, address: 'user/prometheus:9090', tinkerbellJob: '' };
      getConfigStore().set({ production: { ...user, isMetricsEnabled: true } });
      admin.values.production = { defaultTimespan: '6h', ...getConfigStore().get().production };
      expect(getPrometheusInterval('production')).toBe('6h');

      disableMetrics('production');
      expect(getConfigStore().get().production).toEqual({ ...user, isMetricsEnabled: false });
      admin.values.production = { defaultTimespan: '3h', ...getConfigStore().get().production };
      expect(getPrometheusInterval('production')).toBe('3h');
      enableMetrics('production');
      expect(getConfigStore().get().production).toEqual({ ...user, isMetricsEnabled: true });
    }
  );

  it('stores only the toggle when a new cluster inherits its configuration', () => {
    admin.schemaError = missingSchema;
    admin.values.production = {
      address: 'managed/prometheus:9090',
      autoDetect: false,
      defaultTimespan: '6h',
      tinkerbellJob: 'custom-job',
    };
    admin.disabled.add('production.address');
    admin.hidden.add('production.tinkerbellJob');
    disableMetrics('production');
    expect(getConfigStore().get().production).toEqual({ isMetricsEnabled: false });
    enableMetrics('production');
    expect(getConfigStore().get().production).toEqual({ isMetricsEnabled: true });
  });

  it('ignores invalid managed overrides but retains other saved fields when toggling', () => {
    admin.schemaError = missingSchema;
    admin.disabled.add('production.address');
    admin.hidden.add('production.tinkerbellJob');
    admin.values.production = { address: 'managed/prometheus:9090', defaultTimespan: '6h' };
    getConfigStore().set({
      production: { address: 'invalid', tinkerbellJob: 'x'.repeat(256), subPath: '/custom' },
    });

    expect(disableMetrics('production')).toBe(true);
    expect(getConfigStore().get().production).toEqual({
      subPath: '/custom',
      isMetricsEnabled: false,
    });
  });

  it.each([{ value: null }, { value: 'old' }, { value: [] }, { value: [true] }])(
    'never converts a malformed stored record ($value) into a draft',
    ({ value }) => {
      admin.schemaError = missingSchema;
      admin.values.production = { autoDetect: true };
      getConfigStore().set({ production: value as never });
      expect(enableMetrics('production')).toBe(false);
      expect(getConfigStore().get().production).toEqual(value);
    }
  );

  it('does not overwrite saved settings when the effective configuration is rejected', () => {
    admin.schemaError = missingSchema;
    const user = { autoDetect: false, address: 'user/prometheus:9090' };
    getConfigStore().set({ production: user });
    admin.values.production = { ...user, defaultTimespan: 'invalid' };
    expect(enableMetrics('production')).toBe(false);
    expect(getConfigStore().get().production).toEqual(user);
  });

  it('initializes missing settings but does not replace a rejected cluster', () => {
    admin.schemaError = missingSchema;
    const saved = {
      autoDetect: false,
      address: 'monitoring/prometheus:9090',
      subPath: '/metrics',
      defaultTimespan: '6h',
      oldSetting: true,
    };
    getConfigStore().set({ production: saved });

    enableMetrics('new');
    enableMetrics('production');
    disableMetrics('production');
    expect(getConfigStore().get()).toEqual({
      new: { isMetricsEnabled: true },
      production: saved,
    });
  });

  it('discovers on first use without pinning discovery over a later inherited endpoint', async ({
    onTestFinished,
  }) => {
    admin.schemaError = missingSchema;
    const discover = vi.spyOn(request, 'isPrometheusInstalled').mockResolvedValue({
      type: request.KubernetesType.services,
      namespace: 'metrics',
      name: 'detected',
      port: '9090',
    });
    onTestFinished(() => discover.mockRestore());
    enableMetrics('production');
    const saved = getConfigStore().get().production;
    expect(saved).toEqual({ isMetricsEnabled: true });
    expect(await getPrometheusPrefix('production')).toBe('metrics/services/detected:9090');

    admin.values.production = { autoDetect: false, address: 'monitoring/custom:9090', ...saved };
    expect(await getPrometheusPrefix('production')).toBe('monitoring/services/custom:9090');
    expect(discover).toHaveBeenCalledTimes(1);
  });

  it('does not infer discovery over a manual address or a managed setting', async ({
    onTestFinished,
  }) => {
    admin.schemaError = missingSchema;
    const discover = vi.spyOn(request, 'isPrometheusInstalled').mockResolvedValue({
      type: request.KubernetesType.none,
      namespace: undefined,
      name: undefined,
      port: undefined,
    });
    onTestFinished(() => discover.mockRestore());
    const manual = { isMetricsEnabled: true, address: 'monitoring/manual:9090' };
    getConfigStore().set({ production: manual });
    expect(await getPrometheusPrefix('production')).toBe('monitoring/services/manual:9090');
    admin.values.production = manual;
    expect(await getPrometheusPrefix('production')).toBe('monitoring/services/manual:9090');

    admin.disabled.add('production.autoDetect');
    admin.values.production = { isMetricsEnabled: true, autoDetect: undefined };
    expect(await getPrometheusPrefix('production')).toBeNull();
    admin.values = {};
    getConfigStore().set({ production: { isMetricsEnabled: true } });
    expect(await getPrometheusPrefix('production')).toBeNull();
    expect(discover).not.toHaveBeenCalled();
  });

  it('resolves a saved manual address after the user disables discovery', async ({
    onTestFinished,
  }) => {
    const discover = vi.spyOn(request, 'isPrometheusInstalled');
    onTestFinished(() => discover.mockRestore());
    admin.values.production = {
      isMetricsEnabled: true,
      autoDetect: false,
      address: 'stats/chosen:9090',
    };
    getConfigStore().set({
      production: {
        isMetricsEnabled: true,
        autoDetect: false,
        address: 'stats/chosen:9090',
      },
    });

    expect(await getPrometheusPrefix('production')).toBe('stats/services/chosen:9090');
    expect(discover).not.toHaveBeenCalled();
  });

  it('resumes discovery after an inferred manual mode endpoint is withdrawn', async ({
    onTestFinished,
  }) => {
    admin.values.production = { address: 'managed/prometheus:9090' };
    admin.disabled.add('production.address');
    const effective = getEffectiveClusterConfig(undefined, 'production');
    expect(effective).not.toBeNull();

    const initialDraft = getEditableClusterConfig('production', {
      ...effective!,
      isMetricsEnabled: effective!.isMetricsEnabled ?? true,
      defaultTimespan: effective!.defaultTimespan ?? '24h',
      defaultResolution: effective!.defaultResolution ?? 'medium',
    });
    expect(initialDraft).not.toHaveProperty('autoDetect');
    expect(initialDraft).not.toHaveProperty('address');
    getConfigStore().set({ production: { ...initialDraft, tinkerbellJob: 'controller' } });

    admin.values = {};
    const discover = vi.spyOn(request, 'isPrometheusInstalled').mockResolvedValue({
      type: request.KubernetesType.services,
      namespace: 'metrics',
      name: 'detected',
      port: '9090',
    });
    onTestFinished(() => discover.mockRestore());
    expect(await getPrometheusPrefix('production')).toBe('metrics/services/detected:9090');
    expect(discover).toHaveBeenCalledOnce();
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
