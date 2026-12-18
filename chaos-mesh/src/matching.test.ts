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
import type { Experiment, Selector } from './experiments';
import { matchWorkload, ownedPods, type Workload } from './matching';

function experiment(selector: Selector): Experiment {
  return {
    kind: 'PodChaos',
    metadata: { namespace: 'shop', name: 'kill-cart' },
    spec: { action: 'pod-kill', mode: 'one', selector },
  };
}

const pod: Workload = {
  kind: 'Pod',
  metadata: {
    namespace: 'shop',
    name: 'cart-0',
    labels: { app: 'cart', env: 'test' },
    annotations: { team: 'store' },
  },
  spec: { nodeName: 'worker' },
  status: { phase: 'Running' },
};

const namespace = { kind: 'Namespace', metadata: { name: 'shop' } };

describe('matchWorkload', () => {
  it('defaults to the experiment namespace and honors explicit namespace scope', () => {
    expect(matchWorkload(experiment({}), pod)).toBe('Selected');
    expect(matchWorkload(experiment({ namespaces: [] }), namespace)).toBe('Selected');
    const other = experiment({ namespaces: ['other'] });
    expect(matchWorkload(other, pod)).toBeUndefined();
    expect(matchWorkload(other, namespace)).toBeUndefined();
    expect(matchWorkload(other, { kind: 'Namespace', metadata: { name: 'other' } })).toBe(
      'Selected'
    );
  });

  it('uses the explicit pod map instead of all other selectors', () => {
    const explicit = experiment({
      pods: { shop: ['cart-0'] },
      namespaces: ['other'],
      labelSelectors: { app: 'db' },
    });
    expect(matchWorkload(explicit, pod)).toBe('Selected');
    expect(matchWorkload(explicit, namespace)).toBe('Selected');
    expect(
      matchWorkload(explicit, { ...pod, metadata: { ...pod.metadata, name: 'cart-1' } })
    ).toBeUndefined();
    expect(matchWorkload(experiment({ pods: { other: ['cart-0'] } }), pod)).toBeUndefined();
  });

  it.each(['Deployment', 'StatefulSet'])(
    'evaluates %s pod templates, without inferring ownership from a name prefix',
    kind => {
      const controller = {
        kind,
        metadata: { name: 'cart', namespace: 'shop', labels: { app: 'controller' } },
        spec: { template: { metadata: { labels: { app: 'cart' } } } },
      };
      expect(matchWorkload(experiment({ labelSelectors: { app: 'cart' } }), controller)).toBe(
        'Selected'
      );
      expect(
        matchWorkload(experiment({ labelSelectors: { app: 'controller' } }), controller)
      ).toBeUndefined();
      expect(matchWorkload(experiment({ pods: { shop: ['cart-0'] } }), controller)).toBeUndefined();
      expect(
        matchWorkload(experiment({ podPhaseSelectors: ['Running'] }), controller)
      ).toBeUndefined();
    }
  );

  it('requires every label, expression and annotation to match', () => {
    const selector = {
      labelSelectors: { app: 'cart' },
      annotationSelectors: { team: 'store' },
      expressionSelectors: [
        { key: 'app', operator: 'Exists' },
        { key: 'env', operator: 'In', values: ['test', 'staging'] },
        { key: 'production', operator: 'DoesNotExist' },
        { key: 'region', operator: 'NotIn', values: ['east'] },
      ],
    };
    expect(matchWorkload(experiment(selector), pod)).toBe('Selected');
    expect(
      matchWorkload(experiment({ ...selector, annotationSelectors: { team: 'pay' } }), pod)
    ).toBeUndefined();
    expect(
      matchWorkload(
        experiment({ expressionSelectors: [{ key: 'env', operator: 'NotIn', values: ['test'] }] }),
        pod
      )
    ).toBeUndefined();
    expect(
      matchWorkload(experiment({ expressionSelectors: [{ key: 'env', operator: 'Unknown' }] }), pod)
    ).toBeUndefined();
  });

  it('checks pod fields, phase and node, and fails closed for unavailable node labels', () => {
    expect(
      matchWorkload(
        experiment({
          fieldSelectors: { 'metadata.name': 'cart-0', 'spec.nodeName': 'worker' },
          nodes: ['worker'],
          podPhaseSelectors: ['Running'],
        }),
        pod
      )
    ).toBe('Selected');
    expect(
      matchWorkload(experiment({ fieldSelectors: { 'metadata.name': 'cart-1' } }), pod)
    ).toBeUndefined();
    expect(
      matchWorkload(experiment({ fieldSelectors: { unsupported: 'field' } }), pod)
    ).toBeUndefined();
    expect(matchWorkload(experiment({ nodes: ['other'] }), pod)).toBeUndefined();
    expect(matchWorkload(experiment({ nodeSelectors: { role: 'worker' } }), pod)).toBeUndefined();
    expect(matchWorkload(experiment({ podPhaseSelectors: ['Pending'] }), pod)).toBeUndefined();
  });

  it('keeps exact status records when labels change and excludes remote experiments', () => {
    const result = {
      ...experiment({ labelSelectors: { app: 'previous' } }),
      status: {
        experiment: {
          containerRecords: [{ id: 'shop/cart-0/api', phase: 'Not Injected', recoveredCount: 1 }],
        },
      },
    };
    expect(matchWorkload(result, pod)).toBe('Recorded');
    expect(matchWorkload(result, namespace)).toBe('Recorded');
    expect(
      matchWorkload(result, { ...pod, metadata: { name: 'cart-0', namespace: 'other' } })
    ).toBeUndefined();
    const remote = { ...result, spec: { ...result.spec, remoteCluster: 'other' } };
    expect(matchWorkload(remote, pod)).toBeUndefined();
    expect(matchWorkload(remote, namespace)).toBeUndefined();
  });

  it('considers peer selectors in schedules only for the local cluster', () => {
    const schedule = {
      kind: 'Schedule',
      metadata: { name: 'delay', namespace: 'other' },
      spec: {
        type: 'NetworkChaos',
        networkChaos: {
          selector: { namespaces: ['other'] },
          target: { selector: { namespaces: ['shop'], labelSelectors: { app: 'cart' } } },
          remoteCluster: '',
        },
      },
    };
    expect(matchWorkload(schedule, pod)).toBe('Selected');
    schedule.spec.networkChaos.remoteCluster = 'elsewhere';
    expect(matchWorkload(schedule, pod)).toBeUndefined();
  });
});

it('uses controller UIDs to match explicit pods and records through a ReplicaSet', () => {
  const controller = {
    kind: 'Deployment',
    metadata: { name: 'cart', namespace: 'shop', uid: 'deploy-id' },
  };
  const owner = (uid: string) => [{ controller: true, uid }];
  const replicaSet = {
    metadata: {
      name: 'cart-abc',
      namespace: 'shop',
      uid: 'rs-id',
      ownerReferences: owner('deploy-id'),
    },
  };
  const child = { ...pod, metadata: { ...pod.metadata, ownerReferences: owner('rs-id') } };
  const unrelated = {
    ...pod,
    metadata: { ...pod.metadata, name: 'cart-1', ownerReferences: owner('stale-id') },
  };
  const owned = ownedPods(controller, [child, unrelated], [replicaSet]);
  expect(owned).toEqual([child]);
  expect(matchWorkload(experiment({ pods: { shop: ['cart-0'] } }), controller, owned)).toBe(
    'Selected'
  );
  expect(
    matchWorkload(experiment({ pods: { shop: ['cart-1'] } }), controller, owned)
  ).toBeUndefined();
  expect(
    matchWorkload(
      {
        ...experiment({}),
        status: { experiment: { containerRecords: [{ id: 'shop/cart-0', phase: 'Injected' }] } },
      },
      controller,
      owned
    )
  ).toBe('Recorded');
  expect(ownedPods({ ...controller, kind: 'StatefulSet' }, [child], [])).toEqual([]);
  expect(
    ownedPods(
      { ...controller, kind: 'StatefulSet' },
      [{ ...child, metadata: { ...child.metadata, ownerReferences: owner('deploy-id') } }],
      []
    )
  ).toHaveLength(1);
});
