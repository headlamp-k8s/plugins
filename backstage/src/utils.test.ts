/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { effective, mockGet, mockIsHidden, mockIsDisabled } = vi.hoisted(() => ({
  effective: {} as Record<string, unknown>,
  mockGet: vi.fn(),
  mockIsHidden: vi.fn<(plugin: string, key: string, ...nested: string[]) => boolean>(() => false),
  mockIsDisabled: vi.fn<(plugin: string, key: string, ...nested: string[]) => boolean>(() => false),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ConfigStore: vi.fn().mockImplementation(function (this: { get: typeof mockGet }) {
    this.get = mockGet;
  }),
  Settings: {
    get: (_plugin: string, key: string) => effective[key],
    isHidden: mockIsHidden,
    isDisabled: mockIsDisabled,
    validateForPlugin: (_plugin: string, value: Record<string, unknown>) => {
      const entries = Object.values(value);
      const clusterConfig = entries[0] as Record<string, unknown> | undefined;
      const url = clusterConfig?.backstageUrl;
      const validUrl = typeof url === 'string' && /^https?:\/\/[^/\s]+(?:[/?#][^\s]*)?$/i.test(url);
      return {
        valid:
          entries.length === 1 &&
          !!clusterConfig &&
          Object.keys(clusterConfig).every(key => key === 'backstageUrl') &&
          validUrl,
      };
    },
  },
}));

import { ConfigStore } from '@kinvolk/headlamp-plugin/lib';
import { getClusterConfig, getConfigStore, isValidBackstageBaseUrl } from './utils';

describe('getConfigStore', () => {
  it('uses the backstage plugin config key', () => {
    getConfigStore();
    expect(ConfigStore).toHaveBeenCalledWith('@headlamp-k8s/backstage');
  });
});

describe('getClusterConfig', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockIsHidden.mockReturnValue(false);
    mockIsDisabled.mockReturnValue(false);
    for (const key of Object.keys(effective)) delete effective[key];
  });

  it('returns null when no config is stored', () => {
    mockGet.mockReturnValue(undefined);
    expect(getClusterConfig('my-cluster')).toBeNull();
  });

  it('returns null when the cluster is not in config', () => {
    mockGet.mockReturnValue({ other: { backstageUrl: 'https://example.com' } });
    expect(getClusterConfig('my-cluster')).toBeNull();
  });

  it('returns cluster config when present', () => {
    const clusterConf = { backstageUrl: 'https://backstage.example.com' };
    mockGet.mockReturnValue({ 'my-cluster': clusterConf });
    expect(getClusterConfig('my-cluster')).toEqual(clusterConf);
  });

  it('prefers an effective administrator or cluster config', () => {
    mockGet.mockReturnValue({
      'my-cluster': { backstageUrl: 'https://user.example.com' },
    });
    effective['my-cluster'] = { backstageUrl: 'https://admin.example.com' };
    expect(getClusterConfig('my-cluster')).toEqual({
      backstageUrl: 'https://admin.example.com',
    });
  });

  it('does not fall back to a stale user URL after an invalid effective value', () => {
    mockGet.mockReturnValue({
      'my-cluster': { backstageUrl: 'https://user.example.com' },
    });
    effective['my-cluster'] = { backstageUrl: 'javascript:alert(1)' };
    expect(getClusterConfig('my-cluster')).toBeNull();
  });

  it('rejects an effective cluster object with undeclared fields', () => {
    effective['my-cluster'] = {
      backstageUrl: 'https://admin.example.com',
      unexpected: true,
    };
    expect(getClusterConfig('my-cluster')).toBeNull();
  });

  it('does not fall back to a stale URL for a managed empty value', () => {
    mockGet.mockReturnValue({
      'my-cluster': { backstageUrl: 'https://user.example.com' },
    });
    effective['my-cluster'] = undefined;
    mockIsHidden.mockReturnValue(true);
    expect(getClusterConfig('my-cluster')).toBeNull();
  });

  it('checks the nested URL policy independently from the parent cluster policy', () => {
    mockGet.mockReturnValue({
      'my-cluster': { backstageUrl: 'https://user.example.com' },
    });
    mockIsDisabled.mockImplementation(
      (_plugin: string, key: string, nested?: string) =>
        key === 'my-cluster' && nested === 'backstageUrl'
    );

    expect(getClusterConfig('my-cluster')).toBeNull();
    expect(mockIsDisabled).toHaveBeenCalledWith(
      '@headlamp-k8s/backstage',
      'my-cluster',
      'backstageUrl'
    );
  });
});

describe('isValidBackstageBaseUrl', () => {
  it('allows valid http and https urls', () => {
    expect(isValidBackstageBaseUrl('https://backstage.example.com')).toBe(true);
    expect(isValidBackstageBaseUrl('HTTPS://backstage.example.com')).toBe(true);
    expect(isValidBackstageBaseUrl('http://localhost:7007')).toBe(true);
    expect(isValidBackstageBaseUrl('http://example.com/path?query=1')).toBe(true);
  });

  describe('Backstage settings schema', () => {
    const schema = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).headlamp
      ?.settingsSchema;

    it('describes cluster-keyed Backstage URLs', () => {
      expect(schema.additionalProperties).toEqual({ $ref: '#/definitions/clusterConfig' });
    });

    it('accepts case-insensitive HTTP schemes in the schema', () => {
      expect(
        new RegExp(schema.definitions.clusterConfig.properties.backstageUrl.pattern, 'u')
      ).toEqual(expect.objectContaining({}));
      expect(
        new RegExp(schema.definitions.clusterConfig.properties.backstageUrl.pattern).test(
          'HTTPS://backstage.example.com'
        )
      ).toBe(true);
    });

    it('delegates URL and nested-object validation to Headlamp Settings', () => {
      expect(isValidBackstageBaseUrl('https://backstage.example.com')).toBe(true);
      expect(isValidBackstageBaseUrl('javascript:alert(1)')).toBe(false);
    });
  });

  it('rejects unsafe or non-web protocols', () => {
    expect(isValidBackstageBaseUrl('javascript:alert(1)')).toBe(false);
    expect(isValidBackstageBaseUrl('data:text/html,<html>')).toBe(false);
    expect(isValidBackstageBaseUrl('file:///etc/passwd')).toBe(false);
    expect(isValidBackstageBaseUrl('ftp://example.com')).toBe(false);
    expect(isValidBackstageBaseUrl('test:demo')).toBe(false);
  });

  it('rejects malformed urls', () => {
    expect(isValidBackstageBaseUrl('not a url')).toBe(false);
    expect(isValidBackstageBaseUrl('://missing-protocol')).toBe(false);
    expect(isValidBackstageBaseUrl('')).toBe(false);
    expect(isValidBackstageBaseUrl('https://backstage.example.com:99999')).toBe(false);
  });
});
