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

import { clusterNamespaces, clusterNamesInNamespace, KafkaClusterRef } from './clusters';

const clusters: KafkaClusterRef[] = [
  { metadata: { namespace: 'prod', name: 'orders' } },
  { metadata: { namespace: 'prod', name: 'billing' } },
  { metadata: { namespace: 'dev', name: 'sandbox' } },
];

describe('clusterNamespaces', () => {
  it('returns unique namespaces sorted alphabetically', () => {
    expect(clusterNamespaces(clusters)).toEqual(['dev', 'prod']);
  });

  it('returns an empty array when the list is still loading (null)', () => {
    expect(clusterNamespaces(null)).toEqual([]);
  });

  it('ignores clusters without a namespace', () => {
    expect(clusterNamespaces([{ metadata: { name: 'orphan' } }])).toEqual([]);
  });
});

describe('clusterNamesInNamespace', () => {
  it('returns sorted cluster names within the namespace', () => {
    expect(clusterNamesInNamespace(clusters, 'prod')).toEqual(['billing', 'orders']);
  });

  it('returns an empty array when the list is still loading (null)', () => {
    expect(clusterNamesInNamespace(null, 'prod')).toEqual([]);
  });

  it('returns an empty array when no namespace is selected', () => {
    expect(clusterNamesInNamespace(clusters, '')).toEqual([]);
  });
});
