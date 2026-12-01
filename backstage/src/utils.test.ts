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

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGet = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ConfigStore: vi.fn().mockImplementation(function (this: { get: typeof mockGet }) {
    this.get = mockGet;
  }),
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
});

describe('isValidBackstageBaseUrl', () => {
  it('allows valid http and https urls', () => {
    expect(isValidBackstageBaseUrl('https://backstage.example.com')).toBe(true);
    expect(isValidBackstageBaseUrl('http://localhost:7007')).toBe(true);
    expect(isValidBackstageBaseUrl('http://example.com/path?query=1')).toBe(true);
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
  });
});
