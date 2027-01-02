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

/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const mapFixtures = vi.hoisted(() => ({ itemsByKind: {} as Record<string, unknown[]> }));

vi.mock('@kinvolk/headlamp-plugin/lib/k8s/cluster', () => {
  class KubeObject<T> {
    jsonData: T;

    constructor(jsonData: T) {
      this.jsonData = jsonData;
    }

    static useList(this: { kind?: string }) {
      return [mapFixtures.itemsByKind[this.kind ?? ''] ?? null];
    }
  }

  return { KubeObject };
});
vi.mock('@iconify/react', () => ({ Icon: () => null }));
vi.mock('../components/clusterqueues/Detail', () => ({ default: () => null }));
vi.mock('../components/cohorts/Detail', () => ({ default: () => null }));
vi.mock('../components/localqueues/Detail', () => ({ default: () => null }));
vi.mock('../components/resourceflavors/Detail', () => ({ default: () => null }));
vi.mock('../components/workloads/Detail', () => ({ default: () => null }));

import { kueueMapSource } from '../map/kueueMapSource';
import { ClusterQueue } from './clusterQueue';
import { getCohortName } from './clusterQueueCompat';

function makeClusterQueue(spec: Record<string, unknown>, apiVersion = 'kueue.x-k8s.io/v1beta2') {
  return new ClusterQueue({
    apiVersion,
    kind: 'ClusterQueue',
    metadata: { name: 'team-a' },
    spec,
  } as never);
}

describe('getCohortName', () => {
  it('reads the v1beta2 cohortName field', () => {
    expect(getCohortName({ cohortName: 'research' })).toBe('research');
  });

  it('falls back to the v1beta1 cohort field', () => {
    expect(getCohortName({ cohort: 'research' })).toBe('research');
  });

  it('prefers cohortName when both fields are set', () => {
    expect(getCohortName({ cohortName: 'v1beta2-cohort', cohort: 'v1beta1-cohort' })).toBe(
      'v1beta2-cohort'
    );
  });

  it('returns undefined when no cohort is set', () => {
    expect(getCohortName()).toBeUndefined();
    expect(getCohortName({})).toBeUndefined();
    expect(getCohortName({ cohortName: '', cohort: '' })).toBeUndefined();
  });

  it('treats an empty cohortName as unset', () => {
    expect(getCohortName({ cohortName: '', cohort: 'legacy' })).toBe('legacy');
  });
});

describe('Kueue map source cohort edges', () => {
  it('connects v1beta1 ClusterQueues to their Cohort without inventing edges for unset cohorts', () => {
    mapFixtures.itemsByKind = {
      ClusterQueue: [
        {
          cluster: 'main',
          metadata: { uid: 'cq-uid', name: 'team-a' },
          spec: { cohort: 'research' },
          referencedFlavorNames: [],
        },
        {
          cluster: 'main',
          metadata: { uid: 'standalone-uid', name: 'team-b' },
          spec: {},
          referencedFlavorNames: [],
        },
      ],
      Cohort: [{ cluster: 'main', metadata: { uid: 'cohort-uid', name: 'research' } }],
      ResourceFlavor: [],
    };

    const clusterQueueSource = kueueMapSource.sources.find(
      source => source.id === 'kueue-clusterqueues'
    );
    expect(clusterQueueSource).toBeDefined();

    const { result } = renderHook(() => clusterQueueSource!.useData());

    expect(result.current).not.toBeNull();
    expect(result.current).toHaveProperty('edges', [
      { id: 'cq-uid-cohort-uid', source: 'cq-uid', target: 'cohort-uid' },
    ]);
  });
});

describe('ClusterQueue.cohortName', () => {
  it('reads spec.cohortName on v1beta2', () => {
    const clusterQueue = makeClusterQueue({ cohortName: 'research' });

    expect(clusterQueue.cohortName).toBe('research');
  });

  it('reads spec.cohort on v1beta1', () => {
    const clusterQueue = makeClusterQueue({ cohort: 'research' }, 'kueue.x-k8s.io/v1beta1');

    expect(clusterQueue.cohortName).toBe('research');
  });

  it('renders a dash when no cohort is set', () => {
    expect(makeClusterQueue({}).cohortName).toBe('-');
  });
});
