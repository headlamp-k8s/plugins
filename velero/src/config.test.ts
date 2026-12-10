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

const state = vi.hoisted(() => ({
  effective: undefined as unknown,
  calls: [] as Array<[string, string, string | undefined]>,
  hidden: false,
  disabled: false,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => {
  return {
    ConfigStore: class TestConfigStore<T> {
      get(): T | undefined {
        return undefined;
      }
    },
    K8s: {
      useCluster: () => undefined,
    },
    Settings: {
      get: vi.fn((plugin: string, key: string, cluster?: string) => {
        state.calls.push([plugin, key, cluster]);
        return state.effective;
      }),
      isHidden: () => state.hidden,
      isDisabled: () => state.disabled,
      validateForPlugin: (_plugin: string, value: Record<string, unknown>) => ({
        valid:
          typeof value.veleroNamespace === 'string' &&
          /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(value.veleroNamespace) &&
          value.veleroNamespace.length <= 63,
      }),
    },
  };
});

import {
  DEFAULT_VELERO_NAMESPACE,
  getEffectiveVeleroNamespace,
  getVeleroNamespace,
  hasSchemaSettingsAPI,
  isValidVeleroNamespace,
  PLUGIN_NAME,
} from './config';

const packageMetadata = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
  headlamp?: { settingsSchema?: Record<string, unknown> };
};
const schema = packageMetadata.headlamp?.settingsSchema;

describe('Velero settings schema', () => {
  it('declares the generated namespace field and default', () => {
    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: {
        veleroNamespace: {
          type: 'string',
          default: DEFAULT_VELERO_NAMESPACE,
        },
      },
    });
  });

  it('declares the namespace constraints delegated to Settings', () => {
    expect(schema).toMatchObject({
      properties: {
        veleroNamespace: {
          type: 'string',
          default: DEFAULT_VELERO_NAMESPACE,
          maxLength: 63,
        },
      },
    });
  });

  it('rejects invalid namespace path segments at runtime', () => {
    expect(isValidVeleroNamespace('backup-prod')).toBe(true);
    expect(isValidVeleroNamespace('a'.repeat(63))).toBe(true);
    expect(isValidVeleroNamespace('a'.repeat(64))).toBe(false);
    expect(isValidVeleroNamespace('../kube-system')).toBe(false);
    expect(isValidVeleroNamespace('Backup')).toBe(false);
  });
});

describe('Velero effective settings', () => {
  beforeEach(() => {
    state.effective = undefined;
    state.calls = [];
    state.hidden = false;
    state.disabled = false;
  });

  it('reads administrator and cluster effective values through Settings', () => {
    state.effective = 'velero-production';

    expect(hasSchemaSettingsAPI()).toBe(true);
    expect(getEffectiveVeleroNamespace({ veleroNamespace: 'user-value' }, 'production')).toBe(
      'velero-production'
    );
    expect(state.calls).toEqual([[PLUGIN_NAME, 'veleroNamespace', 'production']]);
  });

  it('falls back to the legacy user value and default', () => {
    expect(getEffectiveVeleroNamespace({ veleroNamespace: 'backup' })).toBe('backup');
    expect(getEffectiveVeleroNamespace()).toBe(DEFAULT_VELERO_NAMESPACE);
  });

  it('cannot place Kubernetes requests in another path through an invalid value', () => {
    state.effective = '../kube-system';

    expect(isValidVeleroNamespace(state.effective)).toBe(false);
    expect(getEffectiveVeleroNamespace({ veleroNamespace: 'user-value' })).toBe(
      DEFAULT_VELERO_NAMESPACE
    );
    expect(getVeleroNamespace({ veleroNamespace: 'kube-system/secrets' })).toBe(
      DEFAULT_VELERO_NAMESPACE
    );
  });

  it('rejects a persisted non-string setting without reviving another value', () => {
    state.effective = 42;
    expect(getEffectiveVeleroNamespace({ veleroNamespace: 'user-value' })).toBe(
      DEFAULT_VELERO_NAMESPACE
    );
  });

  it('does not revive a user namespace for a managed empty value', () => {
    state.hidden = true;
    expect(getEffectiveVeleroNamespace({ veleroNamespace: 'user-value' })).toBe(
      DEFAULT_VELERO_NAMESPACE
    );
  });
});
