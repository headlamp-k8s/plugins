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

import { describe, expect, it } from 'vitest';
import {
  getDefinitionNames,
  getPreviousRevision,
  getRevisionChanges,
  getRevisionNumber,
  getRevisionsOfApplication,
  KubeVelaApplicationRevision,
} from './revisionChanges';

type AppSpec = NonNullable<NonNullable<KubeVelaApplicationRevision['spec']>['application']>['spec'];

function makeRevision(
  name: string,
  appSpec: AppSpec = {},
  extra: Partial<KubeVelaApplicationRevision> = {}
): KubeVelaApplicationRevision {
  return {
    apiVersion: 'core.oam.dev/v1beta1',
    kind: 'ApplicationRevision',
    metadata: {
      name,
      namespace: 'demo',
      uid: name,
      creationTimestamp: '',
      labels: { 'app.oam.dev/name': name.replace(/-v\d+$/, '') },
    },
    spec: { application: { spec: appSpec } },
    ...extra,
  } as KubeVelaApplicationRevision;
}

function fieldsOf(revision: KubeVelaApplicationRevision) {
  return revision.spec ?? {};
}

describe('revision ordering', () => {
  const revisions = [
    makeRevision('shop-v2'),
    makeRevision('shop-v10'),
    makeRevision('shop-v1'),
    makeRevision('other-v3'),
  ];

  it('reads the revision number from the name', () => {
    expect(getRevisionNumber(makeRevision('shop-v12'))).toBe(12);
    expect(getRevisionNumber(makeRevision('shop'))).toBe(0);
  });

  it('lists the revisions of one application, newest first by number', () => {
    expect(getRevisionsOfApplication(revisions, 'shop').map(r => r.metadata.name)).toEqual([
      'shop-v10',
      'shop-v2',
      'shop-v1',
    ]);
  });

  it('finds the closest older revision even when some were garbage collected', () => {
    expect(getPreviousRevision(revisions, revisions[1])?.metadata.name).toBe('shop-v2');
    expect(getPreviousRevision(revisions, revisions[2])).toBeUndefined();
  });
});

describe('getRevisionChanges', () => {
  const before = makeRevision('shop-v1', {
    components: [
      {
        name: 'web',
        type: 'webservice',
        properties: { image: 'nginx:1', port: 80 },
        traits: [{ type: 'scaler' }, { type: 'gateway' }],
      },
      { name: 'cache', type: 'webservice' },
    ],
    policies: [{ name: 'topology', type: 'topology' }],
    workflow: { steps: [{ name: 'deploy', type: 'deploy' }] },
  });

  it('reports nothing when only key order differs', () => {
    const after = makeRevision('shop-v2', {
      ...before.spec?.application?.spec,
      components: [
        {
          name: 'web',
          type: 'webservice',
          properties: { port: 80, image: 'nginx:1' },
          traits: [{ type: 'scaler' }, { type: 'gateway' }],
        },
        { name: 'cache', type: 'webservice' },
      ],
    });
    expect(getRevisionChanges(fieldsOf(before), fieldsOf(after))).toEqual([]);
  });

  it('reports added, removed and changed components with details', () => {
    const after = makeRevision('shop-v2', {
      components: [
        {
          name: 'web',
          type: 'worker',
          properties: { image: 'nginx:2', port: 80 },
          traits: [{ type: 'scaler' }, { type: 'storage' }],
        },
        { name: 'queue', type: 'worker' },
      ],
      policies: [{ name: 'topology', type: 'topology' }],
      workflow: { steps: [{ name: 'deploy', type: 'deploy' }] },
    });
    expect(getRevisionChanges(fieldsOf(before), fieldsOf(after))).toEqual([
      {
        part: 'Component',
        name: 'web',
        change: 'changed',
        details: [
          'type webservice → worker',
          'properties changed',
          'trait storage added',
          'trait gateway removed',
        ],
      },
      { part: 'Component', name: 'queue', change: 'added', details: [] },
      { part: 'Component', name: 'cache', change: 'removed', details: [] },
    ]);
  });

  it('reports policy and workflow changes', () => {
    const after = makeRevision('shop-v2', {
      components: before.spec?.application?.spec?.components,
      policies: [{ name: 'topology', type: 'override' }],
      workflow: { steps: [{ name: 'approve', type: 'suspend' }] },
    });
    expect(getRevisionChanges(fieldsOf(before), fieldsOf(after))).toEqual([
      {
        part: 'Policy',
        name: 'topology',
        change: 'changed',
        details: ['type topology → override'],
      },
      { part: 'Workflow', name: 'workflow', change: 'changed', details: [] },
    ]);
  });
});

describe('getDefinitionNames', () => {
  it('lists only the kinds the revision recorded', () => {
    const revision = makeRevision(
      'shop-v1',
      {},
      {
        spec: {
          componentDefinitions: { webservice: {}, worker: {} },
          traitDefinitions: { scaler: {} },
        },
      }
    );
    expect(getDefinitionNames(fieldsOf(revision))).toEqual([
      { kind: 'Component', names: ['webservice', 'worker'] },
      { kind: 'Trait', names: ['scaler'] },
    ]);
  });
});
