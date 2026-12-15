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

import { formatNodeIds, kafkaReplicasText, storageSummary, storageVolumes } from './nodePool';

describe('storageSummary', () => {
  it('returns a dash when the pool has no storage', () => {
    expect(storageSummary(undefined)).toBe('-');
  });

  it('shows the size of a persistent volume', () => {
    expect(storageSummary({ type: 'persistent-claim', size: '100Gi' })).toBe('persistent 100Gi');
  });

  it('shows ephemeral storage by its type', () => {
    expect(storageSummary({ type: 'ephemeral' })).toBe('ephemeral');
    expect(storageSummary({ type: 'ephemeral', sizeLimit: '1Gi' })).toBe('ephemeral 1Gi');
  });

  it('lists every jbod volume', () => {
    expect(
      storageSummary({
        type: 'jbod',
        volumes: [
          { id: 0, type: 'persistent-claim', size: '100Gi' },
          { id: 1, type: 'ephemeral' },
        ],
      })
    ).toBe('jbod: persistent 100Gi, ephemeral');
  });

  it('handles jbod without volumes', () => {
    expect(storageSummary({ type: 'jbod' })).toBe('jbod');
  });
});

describe('formatNodeIds', () => {
  it('returns a dash when no IDs are assigned yet', () => {
    expect(formatNodeIds(undefined)).toBe('-');
    expect(formatNodeIds([])).toBe('-');
  });

  it('folds consecutive IDs into ranges', () => {
    expect(formatNodeIds([0, 1, 2, 5])).toBe('0-2, 5');
  });

  it('sorts the IDs and drops duplicates', () => {
    expect(formatNodeIds([12, 10, 11, 3, 3])).toBe('3, 10-12');
  });

  it('shows a single ID on its own', () => {
    expect(formatNodeIds([7])).toBe('7');
  });
});

describe('storageVolumes', () => {
  it('returns no rows when storage is missing', () => {
    expect(storageVolumes(undefined)).toEqual([]);
  });

  it('returns one row for a single volume', () => {
    expect(
      storageVolumes({ type: 'persistent-claim', size: '100Gi', class: 'fast', deleteClaim: true })
    ).toEqual([{ type: 'persistent-claim', size: '100Gi', class: 'fast', deleteClaim: true }]);
  });

  it('returns the jbod volumes', () => {
    const volumes = [
      { id: 0, type: 'persistent-claim', size: '100Gi', kraftMetadata: 'shared' },
      { id: 1, type: 'ephemeral' },
    ];
    expect(storageVolumes({ type: 'jbod', volumes })).toEqual(volumes);
  });
});

describe('kafkaReplicasText', () => {
  it('shows the broker count for a cluster without node pools', () => {
    expect(kafkaReplicasText(undefined, 3, 0)).toBe('3');
  });

  it('shows ZooKeeper and Kafka counts', () => {
    expect(kafkaReplicasText(3, 3, 0)).toBe('3 Zookeeper / 3 Kafka');
  });

  it('shows the node pool count when replicas come from node pools', () => {
    expect(kafkaReplicasText(undefined, undefined, 1)).toBe('1 node pool');
    expect(kafkaReplicasText(undefined, undefined, 2)).toBe('2 node pools');
  });

  it('shows N/A when nothing is known yet', () => {
    expect(kafkaReplicasText(undefined, undefined, 0)).toBe('N/A');
  });
});
