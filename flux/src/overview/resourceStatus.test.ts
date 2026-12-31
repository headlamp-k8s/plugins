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
import { countFluxResources, getFluxResourceState } from './resourceStatus';

function makeResource(status?: any, spec: any = {}) {
  return { jsonData: { spec, status } } as any;
}

function ready(conditionStatus: string, reason?: string) {
  return { conditions: [{ type: 'Ready', status: conditionStatus, reason }] };
}

describe('getFluxResourceState', () => {
  it('treats Ready=True as success', () => {
    expect(getFluxResourceState(makeResource(ready('True')))).toBe('success');
  });

  it('treats Ready=False as failed', () => {
    expect(getFluxResourceState(makeResource(ready('False', 'BuildFailed')))).toBe('failed');
  });

  it('treats Ready=Unknown as processing, not failed', () => {
    expect(getFluxResourceState(makeResource(ready('Unknown', 'Progressing')))).toBe('processing');
  });

  it.each(['DependencyNotReady', 'Progressing', 'ReconciliationInProgress'])(
    'treats Ready=False with reason %s as processing',
    reason => {
      expect(getFluxResourceState(makeResource(ready('False', reason)))).toBe('processing');
    }
  );

  it('treats a missing Ready condition as processing', () => {
    const status = { conditions: [{ type: 'Reconciling', status: 'True' }] };
    expect(getFluxResourceState(makeResource(status))).toBe('processing');
  });

  it('treats a status without a conditions array as processing', () => {
    expect(getFluxResourceState(makeResource({ observedGeneration: 1 }))).toBe('processing');
  });

  it('treats a resource with no status as success', () => {
    expect(getFluxResourceState(makeResource(undefined))).toBe('success');
  });

  it('treats a suspended resource as suspended, even when Ready=False', () => {
    expect(getFluxResourceState(makeResource(ready('False'), { suspend: true }))).toBe('suspended');
  });

  it('treats a suspended resource with no status as suspended', () => {
    expect(getFluxResourceState(makeResource(undefined, { suspend: true }))).toBe('suspended');
  });
});

describe('countFluxResources', () => {
  const items = [
    makeResource(ready('True')),
    makeResource(ready('False', 'BuildFailed')),
    makeResource(ready('Unknown', 'Progressing')),
    makeResource(ready('False', 'DependencyNotReady')),
    makeResource(ready('False'), { suspend: true }),
  ];

  it('counts only definitely failed resources as failed', () => {
    expect(countFluxResources(items, 'failed')).toBe(1);
  });

  it('counts reconciling and waiting resources as processing', () => {
    expect(countFluxResources(items, 'processing')).toBe(2);
  });

  it('counts success and suspended separately', () => {
    expect(countFluxResources(items, 'success')).toBe(1);
    expect(countFluxResources(items, 'suspended')).toBe(1);
  });

  it('returns 0 while the list is still loading', () => {
    expect(countFluxResources(null, 'failed')).toBe(0);
  });
});
