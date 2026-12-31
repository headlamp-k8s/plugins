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
  cohortRelationshipKey,
  getChildCohorts,
  getCohortClusterQueues,
  groupChildCohortsByParent,
  groupClusterQueuesByCohort,
} from './cohortRelations';

describe('Cohort relationship helpers', () => {
  it('handles undefined related-resource lists', () => {
    expect(getChildCohorts(undefined, 'default')).toEqual([]);
    expect(getCohortClusterQueues(undefined, 'default')).toEqual([]);
  });

  it('handles empty related-resource lists', () => {
    expect(getChildCohorts([], 'default')).toEqual([]);
    expect(getCohortClusterQueues([], 'default')).toEqual([]);
  });

  it('matches exact child Cohorts', () => {
    const child = { spec: { parentName: 'default' } };

    expect(getChildCohorts([child], 'default')).toEqual([child]);
  });

  it('excludes Cohorts with a different parent', () => {
    expect(
      getChildCohorts(
        [{ spec: { parentName: 'default' } }, { spec: { parentName: 'other' } }],
        'default'
      )
    ).toHaveLength(1);
  });

  it('matches exact ClusterQueue Cohorts', () => {
    const clusterQueue = { spec: { cohortName: 'default' } };

    expect(getCohortClusterQueues([clusterQueue], 'default')).toEqual([clusterQueue]);
  });

  it('excludes ClusterQueues without cohortName', () => {
    expect(
      getCohortClusterQueues([{ spec: { cohortName: 'default' } }, { spec: {} }], 'default')
    ).toHaveLength(1);
  });

  it('groups child Cohorts by parentName', () => {
    const childA = { spec: { parentName: 'default' } };
    const childB = { spec: { parentName: 'default' } };
    const root = { spec: {} };

    const groups = groupChildCohortsByParent([childA, childB, root]);

    expect(groups.get(cohortRelationshipKey('default'))).toEqual([childA, childB]);
    expect(groups.has(cohortRelationshipKey(''))).toBe(false);
  });

  it('groups ClusterQueues by cohortName', () => {
    const clusterQueueA = { spec: { cohortName: 'default' } };
    const clusterQueueB = { spec: { cohortName: 'default' } };
    const standaloneClusterQueue = { spec: {} };

    const groups = groupClusterQueuesByCohort([
      clusterQueueA,
      clusterQueueB,
      standaloneClusterQueue,
    ]);

    expect(groups.get(cohortRelationshipKey('default'))).toEqual([clusterQueueA, clusterQueueB]);
    expect(groups.has(cohortRelationshipKey(''))).toBe(false);
  });

  it('keeps child Cohorts and member ClusterQueues in their own clusters', () => {
    const childA = { cluster: 'east', spec: { parentName: 'default' } };
    const childB = { cluster: 'west', spec: { parentName: 'default' } };
    const queueA = { cluster: 'east', spec: { cohortName: 'default' } };
    const queueB = { cluster: 'west', spec: { cohortName: 'default' } };

    const children = groupChildCohortsByParent([childA, childB]);
    const queues = groupClusterQueuesByCohort([queueA, queueB]);
    expect(children.get(cohortRelationshipKey('default', 'east'))).toEqual([childA]);
    expect(children.get(cohortRelationshipKey('default', 'west'))).toEqual([childB]);
    expect(queues.get(cohortRelationshipKey('default', 'east'))).toEqual([queueA]);
    expect(queues.get(cohortRelationshipKey('default', 'west'))).toEqual([queueB]);
    expect(getChildCohorts([childA, childB], 'default', 'east')).toEqual([childA]);
    expect(getCohortClusterQueues([queueA, queueB], 'default', 'west')).toEqual([queueB]);
  });
});
