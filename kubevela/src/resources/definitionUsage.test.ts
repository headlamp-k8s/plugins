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
import type { KubeVelaApplication } from './applicationStatus';
import {
  getApplicationsUsingDefinition,
  getUsedTypes,
  getWorkload,
  KubeVelaDefinition,
} from './definitionUsage';

function makeApp(
  name: string,
  namespace: string,
  spec: KubeVelaApplication['spec']
): KubeVelaApplication {
  return {
    apiVersion: 'core.oam.dev/v1beta1',
    kind: 'Application',
    metadata: { name, namespace, uid: `${namespace}/${name}`, creationTimestamp: '' },
    spec,
  } as KubeVelaApplication;
}

function makeDefinition(
  name: string,
  namespace: string,
  spec: KubeVelaDefinition['spec'] = {}
): KubeVelaDefinition {
  return {
    apiVersion: 'core.oam.dev/v1beta1',
    kind: 'ComponentDefinition',
    metadata: { name, namespace, uid: `${namespace}/${name}`, creationTimestamp: '' },
    spec,
  } as KubeVelaDefinition;
}

describe('getUsedTypes', () => {
  const app = makeApp('shop', 'demo', {
    components: [
      { name: 'web', type: 'webservice@v2', traits: [{ type: 'scaler' }, { type: 'gateway' }] },
      { name: 'worker', type: 'worker', traits: [{ type: 'scaler' }] },
    ],
    policies: [{ name: 'topology', type: 'topology' }],
    workflow: {
      steps: [
        { name: 'group', type: 'step-group', subSteps: [{ name: 'apply', type: 'deploy' }] },
        { name: 'approve', type: 'suspend' },
      ],
    },
  });

  it('reads component types without the version suffix', () => {
    expect([...getUsedTypes(app, 'component')]).toEqual(['webservice', 'worker']);
  });

  it('reads trait types of every component once', () => {
    expect([...getUsedTypes(app, 'trait')]).toEqual(['scaler', 'gateway']);
  });

  it('reads policy types', () => {
    expect([...getUsedTypes(app, 'policy')]).toEqual(['topology']);
  });

  it('reads workflow step types including sub-steps', () => {
    expect([...getUsedTypes(app, 'workflowstep')]).toEqual(['step-group', 'deploy', 'suspend']);
  });

  it('returns nothing for an application without a spec', () => {
    expect(getUsedTypes({ ...app, spec: undefined } as never, 'component').size).toBe(0);
  });
});

describe('getApplicationsUsingDefinition', () => {
  const inDemo = makeApp('a', 'demo', { components: [{ name: 'c', type: 'webservice' }] });
  const inTeam = makeApp('b', 'team', { components: [{ name: 'c', type: 'webservice' }] });
  const other = makeApp('c', 'demo', { components: [{ name: 'c', type: 'worker' }] });
  const apps = [inDemo, inTeam, other];

  it('matches applications in every namespace for a vela-system definition', () => {
    const definition = makeDefinition('webservice', 'vela-system');
    expect(
      getApplicationsUsingDefinition(definition, 'component', apps, [definition]).map(
        app => app.metadata.name
      )
    ).toEqual(['a', 'b']);
  });

  it('skips namespaces that have their own definition with the same name', () => {
    const system = makeDefinition('webservice', 'vela-system');
    const local = makeDefinition('webservice', 'team');
    const users = getApplicationsUsingDefinition(system, 'component', apps, [system, local]);
    expect(users.map(app => app.metadata.name)).toEqual(['a']);
    expect(
      getApplicationsUsingDefinition(local, 'component', apps, [system, local]).map(
        app => app.metadata.name
      )
    ).toEqual(['b']);
  });

  it('matches only its own namespace for a definition outside vela-system', () => {
    const definition = makeDefinition('webservice', 'demo');
    expect(
      getApplicationsUsingDefinition(definition, 'component', apps, [definition]).map(
        app => app.metadata.name
      )
    ).toEqual(['a']);
  });
});

describe('getWorkload', () => {
  it('shows the workload kind and API version', () => {
    expect(
      getWorkload(
        makeDefinition('webservice', 'vela-system', {
          workload: { definition: { apiVersion: 'apps/v1', kind: 'Deployment' } },
        })
      )
    ).toBe('Deployment apps/v1');
  });

  it('falls back to the workload type', () => {
    expect(
      getWorkload(
        makeDefinition('ref', 'vela-system', { workload: { type: 'autodetects.core.oam.dev' } })
      )
    ).toBe('autodetects.core.oam.dev');
  });
});
