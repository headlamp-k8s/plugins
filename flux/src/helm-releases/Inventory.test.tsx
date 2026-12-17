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

describe('parseHelmTemplate', () => {
  function template(yaml: string) {
    return { data: Buffer.from(yaml).toString('base64') };
  }

  it('reads the kind, apiVersion and namespace of a single document', () => {
    const yaml = [
      'apiVersion: apps/v1',
      'kind: Deployment',
      'metadata:',
      '  name: {{ .Release.Name }}',
      '  namespace: {{ .Release.Namespace }}',
      'spec:',
      '  replicas: 1',
    ].join('\n');

    expect(parseHelmTemplate(template(yaml))).toEqual([
      { kind: 'Deployment', apiVersion: 'apps/v1', hasNamespace: true },
    ]);
  });

  it('returns every document of a template that holds several', () => {
    const yaml = [
      '---',
      'apiVersion: v1',
      'kind: ServiceAccount',
      'metadata:',
      '  name: demo',
      '  namespace: default',
      '---',
      'apiVersion: rbac.authorization.k8s.io/v1',
      'kind: ClusterRole',
      'metadata:',
      '  name: demo',
      'rules: []',
    ].join('\n');

    const resources = parseHelmTemplate(template(yaml)).filter(resource => resource.kind);
    expect(resources).toEqual([
      { kind: 'ServiceAccount', apiVersion: 'v1', hasNamespace: true },
      { kind: 'ClusterRole', apiVersion: 'rbac.authorization.k8s.io/v1', hasNamespace: false },
    ]);
  });

  it('reads a document whose root keys are indented', () => {
    const yaml = [
      '{{- if .Values.enabled }}',
      '  apiVersion: v1',
      '  kind: ConfigMap',
      '  metadata:',
      '    name: demo',
      '    namespace: default',
      '{{- end }}',
    ].join('\n');

    expect(parseHelmTemplate(template(yaml))).toEqual([
      { kind: 'ConfigMap', apiVersion: 'v1', hasNamespace: true },
    ]);
  });

  it.each([
    ['at the root', ''],
    ['with indented root keys', '  '],
  ])('does not read the pod template metadata as the root metadata %s', (_, indent) => {
    const yaml = [
      'apiVersion: apps/v1',
      'kind: Deployment',
      'metadata:',
      '  name: demo',
      'spec:',
      '  template:',
      '    metadata:',
      '      namespace: other',
      '      labels:',
      '        app: demo',
    ]
      .map(line => indent + line)
      .join('\n');

    expect(parseHelmTemplate(template(yaml))).toEqual([
      { kind: 'Deployment', apiVersion: 'apps/v1', hasNamespace: false },
    ]);
  });

  it('finds the root keys when spec comes before them', () => {
    const yaml = [
      'spec:',
      '  template:',
      '    metadata:',
      '      labels:',
      '        app: demo',
      'metadata:',
      '  name: demo',
      '  namespace: default',
      'kind: Deployment',
      'apiVersion: apps/v1',
    ].join('\n');

    expect(parseHelmTemplate(template(yaml))).toEqual([
      { kind: 'Deployment', apiVersion: 'apps/v1', hasNamespace: true },
    ]);
  });
});
