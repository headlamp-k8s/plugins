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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { Base64 } from 'js-base64';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { inventoryNameLink, parseHelmTemplate } from './Inventory';

vi.mock('../common/Table', () => ({ default: () => null }));

type HelmItem = Parameters<typeof inventoryNameLink>[0];

function clusterScopedRoleItem(): HelmItem {
  return {
    kind: 'Role',
    groupName: 'iam.aws.upbound.io',
    apiVersion: 'iam.aws.upbound.io/v1beta1',
    metadata: { name: 'some-role', namespace: undefined },
  } as unknown as HelmItem;
}

function namespacedRoleItem(): HelmItem {
  return {
    kind: 'Role',
    groupName: 'rbac.authorization.k8s.io',
    apiVersion: 'rbac.authorization.k8s.io/v1',
    metadata: { name: 'some-role', namespace: 'default' },
  } as unknown as HelmItem;
}

describe('helm-releases inventoryNameLink', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/c/test-cluster/');
  });

  it('resolves a colliding Kind to the built-in namespaced class', () => {
    expect(K8s.ResourceClasses['Role'].isNamespaced).toBe(true);
  });

  it('renders the plain name for a cluster-scoped resource with a built-in namespaced Kind', () => {
    expect(inventoryNameLink(clusterScopedRoleItem())).toBe('some-role');
  });

  it('still links a namespaced resource that has a namespace', () => {
    expect(React.isValidElement(inventoryNameLink(namespacedRoleItem()))).toBe(true);
  });
});

const tpl = (yaml: string) => ({ data: Base64.encode(yaml) });

describe('helm-releases parseHelmTemplate', () => {
  it('parses a single resource', () => {
    const result = parseHelmTemplate(
      tpl('apiVersion: v1\nkind: ServiceAccount\nmetadata:\n  name: demo\n')
    );
    expect(result).toEqual([{ kind: 'ServiceAccount', apiVersion: 'v1', hasNamespace: false }]);
  });

  it('returns every resource in a multi-document template', () => {
    const yaml = [
      'apiVersion: v1',
      'kind: ServiceAccount',
      'metadata:',
      '  name: demo',
      '---',
      'apiVersion: rbac.authorization.k8s.io/v1',
      'kind: ClusterRole',
      'metadata:',
      '  name: demo',
    ].join('\n');
    expect(parseHelmTemplate(tpl(yaml))).toEqual([
      { kind: 'ServiceAccount', apiVersion: 'v1', hasNamespace: false },
      { kind: 'ClusterRole', apiVersion: 'rbac.authorization.k8s.io/v1', hasNamespace: false },
    ]);
  });

  it('parses indented templates inside a Helm conditional', () => {
    const yaml = [
      '{{- if .Values.enabled }}',
      '  apiVersion: v1',
      '  kind: ConfigMap',
      '  metadata:',
      '    name: demo',
      '    namespace: default',
      '{{- end }}',
    ].join('\n');
    expect(parseHelmTemplate(tpl(yaml))).toEqual([
      { kind: 'ConfigMap', apiVersion: 'v1', hasNamespace: true },
    ]);
  });

  it('finds kind when it comes after metadata', () => {
    const yaml = 'apiVersion: v1\nmetadata:\n  name: demo\nkind: Secret\n';
    expect(parseHelmTemplate(tpl(yaml))).toEqual([
      { kind: 'Secret', apiVersion: 'v1', hasNamespace: false },
    ]);
  });

  it('skips documents without a kind and ignores empty documents', () => {
    expect(parseHelmTemplate(tpl('---\n# only a comment\n---\n'))).toEqual([]);
  });
});
