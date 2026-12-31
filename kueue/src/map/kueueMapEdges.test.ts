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
import { getOwnerEdges, getReferenceEdges, KueueMapObject } from './kueueMapEdges';

function object(
  uid: string,
  name: string,
  extra: Partial<KueueMapObject['metadata']> & { cluster?: string; target?: string[] } = {}
) {
  const { cluster = 'main', target = [], ...metadata } = extra;
  return { cluster, target, metadata: { uid, name, ...metadata } };
}

describe('getReferenceEdges', () => {
  it('links an object to the targets it names', () => {
    const clusterQueue = object('cq', 'team', { target: ['cpu', 'gpu', 'missing'] });
    const flavors = [object('cpu-uid', 'cpu'), object('gpu-uid', 'gpu')];

    expect(getReferenceEdges([clusterQueue], flavors, cq => cq.target)).toEqual([
      { id: 'cq-cpu-uid', source: 'cq', target: 'cpu-uid' },
      { id: 'cq-gpu-uid', source: 'cq', target: 'gpu-uid' },
    ]);
  });

  it('only matches targets in the same cluster', () => {
    const localQueue = object('lq', 'team', { target: ['shared'] });
    const clusterQueues = [object('other', 'shared', { cluster: 'other' })];

    expect(getReferenceEdges([localQueue], clusterQueues, lq => lq.target)).toEqual([]);
  });

  it('only matches targets in the same namespace when asked to', () => {
    const workload = object('wl', 'job-a', { namespace: 'a', target: ['user-queue'] });
    const localQueues = [
      object('lq-b', 'user-queue', { namespace: 'b' }),
      object('lq-a', 'user-queue', { namespace: 'a' }),
    ];

    expect(getReferenceEdges([workload], localQueues, wl => wl.target, true)).toEqual([
      { id: 'wl-lq-a', source: 'wl', target: 'lq-a' },
    ]);
  });

  it('links ClusterQueues to matching AdmissionChecks in the same cluster and ignores missing ones', () => {
    const clusterQueue = object('cq-1', 'team-a', {
      cluster: 'main',
      target: ['prov-req', 'missing-check'],
    });
    const checks = [
      object('ac-main', 'prov-req', { cluster: 'main' }),
      object('ac-other', 'prov-req', { cluster: 'other' }),
    ];

    expect(getReferenceEdges([clusterQueue], checks, cq => cq.target)).toEqual([
      { id: 'cq-1-ac-main', source: 'cq-1', target: 'ac-main' },
    ]);
  });
});

describe('getOwnerEdges', () => {
  it('links an object to each owner', () => {
    const workload = object('wl', 'job-a', { ownerReferences: [{ uid: 'job-uid' }] });

    expect(getOwnerEdges([workload, object('orphan', 'orphan')])).toEqual([
      { id: 'wl-job-uid', source: 'wl', target: 'job-uid' },
    ]);
  });
});
