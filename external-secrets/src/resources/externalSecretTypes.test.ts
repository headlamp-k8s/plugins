import { describe, expect, it } from 'vitest';
import {
  ExternalSecretDataFrom,
  ExternalSecretSpec,
  formatDataFromRemoteRef,
  formatGeneratorRef,
  formatStoreRef,
  formatTagSelector,
  getStoreKind,
  getStoreName,
  getTargetSecretName,
} from './externalSecretTypes';

describe('getTargetSecretName', () => {
  it('uses spec.target.name when set', () => {
    const spec: ExternalSecretSpec = { target: { name: 'custom-secret' } };
    expect(getTargetSecretName(spec, 'db-credentials')).toBe('custom-secret');
  });

  it('defaults to the resource name when spec.target.name is not set', () => {
    expect(getTargetSecretName({}, 'db-credentials')).toBe('db-credentials');
    expect(getTargetSecretName({ target: {} }, 'db-credentials')).toBe('db-credentials');
    expect(getTargetSecretName(undefined, 'db-credentials')).toBe('db-credentials');
  });
});

describe('getStoreName and getStoreKind', () => {
  it('returns the referenced store', () => {
    const spec: ExternalSecretSpec = {
      secretStoreRef: { name: 'vault-backend', kind: 'ClusterSecretStore' },
    };
    expect(getStoreName(spec)).toBe('vault-backend');
    expect(getStoreKind(spec)).toBe('ClusterSecretStore');
  });

  it('defaults the kind to SecretStore and the name to a dash', () => {
    expect(getStoreKind({ secretStoreRef: { name: 'vault-backend' } })).toBe('SecretStore');
    expect(getStoreName({})).toBe('-');
    expect(getStoreName(undefined)).toBe('-');
    expect(getStoreKind(undefined)).toBe('SecretStore');
  });
});

describe('formatStoreRef', () => {
  it('joins kind and name, defaulting an absent kind to SecretStore', () => {
    expect(
      formatStoreRef({ secretStoreRef: { name: 'vault-backend', kind: 'ClusterSecretStore' } })
    ).toBe('ClusterSecretStore/vault-backend');
    expect(formatStoreRef({ secretStoreRef: { name: 'vault-backend' } })).toBe(
      'SecretStore/vault-backend'
    );
  });

  it('is a dash when the store name is absent, even if a kind is set', () => {
    expect(formatStoreRef({})).toBe('-');
    expect(formatStoreRef(undefined)).toBe('-');
    expect(formatStoreRef({ secretStoreRef: { name: '', kind: 'ClusterSecretStore' } })).toBe('-');
  });
});

describe('formatDataFromRemoteRef', () => {
  it('shows an extract key', () => {
    const entry: ExternalSecretDataFrom = { extract: { key: 'prod/db' } };
    expect(formatDataFromRemoteRef(entry)).toBe('prod/db');
  });

  it('shows a find path and name regexp', () => {
    expect(formatDataFromRemoteRef({ find: { path: 'prod/' } })).toBe('prod/');
    expect(formatDataFromRemoteRef({ find: { name: { regexp: 'db-.*' } } })).toBe('db-.*');
  });

  it('shows find.tags instead of a dash', () => {
    expect(formatTagSelector({ env: 'prod', app: 'db' })).toBe('env=prod, app=db');
    expect(formatTagSelector({})).toBeUndefined();
    expect(formatDataFromRemoteRef({ find: { tags: { env: 'prod', app: 'db' } } })).toBe(
      'tags: env=prod, app=db'
    );
    expect(formatDataFromRemoteRef({ find: { path: 'prod/', tags: { env: 'prod' } } })).toBe(
      'prod/, tags: env=prod'
    );
  });

  it('shows a generator kind and name', () => {
    expect(formatGeneratorRef({ kind: 'Password', name: 'db-password' })).toBe(
      'Password/db-password'
    );
    expect(formatGeneratorRef({})).toBeUndefined();
    expect(
      formatDataFromRemoteRef({
        sourceRef: { generatorRef: { kind: 'Password', name: 'db-password' } },
      })
    ).toBe('Password/db-password');
  });

  it('is a dash when the entry has no extract, find, or generator', () => {
    expect(formatDataFromRemoteRef({})).toBe('-');
    expect(formatDataFromRemoteRef({ sourceRef: {} })).toBe('-');
  });
});
