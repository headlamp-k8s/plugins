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

import {
  getNamespaceQueueDequeueStrategy,
  getNamespaceQueueState,
  getResourceNames,
  isNamespaceQueueReclaimable,
} from './namespaceQueue';

describe('getNamespaceQueueState', () => {
  it('returns the observed state', () => {
    expect(getNamespaceQueueState('Open')).toBe('Open');
    expect(getNamespaceQueueState('Closed')).toBe('Closed');
  });

  it('falls back to Unknown while the controller has not reported a state', () => {
    expect(getNamespaceQueueState(undefined)).toBe('Unknown');
  });
});

describe('isNamespaceQueueReclaimable', () => {
  it('treats an unset value as reclaimable', () => {
    expect(isNamespaceQueueReclaimable(undefined)).toBe(true);
  });

  it('only returns false when reclaiming is explicitly disabled', () => {
    expect(isNamespaceQueueReclaimable(true)).toBe(true);
    expect(isNamespaceQueueReclaimable(false)).toBe(false);
  });
});

describe('getNamespaceQueueDequeueStrategy', () => {
  it('defaults to traverse', () => {
    expect(getNamespaceQueueDequeueStrategy(undefined)).toBe('traverse');
  });

  it('returns the configured strategy', () => {
    expect(getNamespaceQueueDequeueStrategy('fifo')).toBe('fifo');
    expect(getNamespaceQueueDequeueStrategy('traverse')).toBe('traverse');
  });
});

describe('getResourceNames', () => {
  it('returns each resource name once across maps', () => {
    expect(
      getResourceNames({ cpu: '2', memory: '4Gi' }, { cpu: '1' }, { 'nvidia.com/gpu': 1 })
    ).toEqual(['cpu', 'memory', 'nvidia.com/gpu']);
  });

  it('ignores missing maps', () => {
    expect(getResourceNames(undefined, { cpu: '2' }, undefined)).toEqual(['cpu']);
    expect(getResourceNames()).toEqual([]);
  });
});
