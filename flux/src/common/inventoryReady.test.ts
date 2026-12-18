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
import { inventoryReadyStatus } from './inventoryReady';

describe('inventoryReadyStatus', () => {
  it('reports a failing Ready condition as False', () => {
    expect(inventoryReadyStatus({ conditions: [{ type: 'Ready', status: 'False' }] })).toBe(
      'False'
    );
  });

  it('reports a passing Ready condition as True', () => {
    expect(inventoryReadyStatus({ conditions: [{ type: 'Ready', status: 'True' }] })).toBe('True');
  });

  it('reports a Ready condition still reconciling as Unknown', () => {
    expect(inventoryReadyStatus({ conditions: [{ type: 'Ready', status: 'Unknown' }] })).toBe(
      'Unknown'
    );
  });

  it('uses Available for Deployments', () => {
    expect(
      inventoryReadyStatus({
        conditions: [
          { type: 'Progressing', status: 'True' },
          { type: 'Available', status: 'False' },
        ],
      })
    ).toBe('False');
  });

  it('uses NamesAccepted for CustomResourceDefinitions', () => {
    expect(
      inventoryReadyStatus({
        conditions: [
          { type: 'NamesAccepted', status: 'True' },
          { type: 'Established', status: 'True' },
        ],
      })
    ).toBe('True');
  });

  it('prefers Ready over the other condition types', () => {
    expect(
      inventoryReadyStatus({
        conditions: [
          { type: 'Available', status: 'True' },
          { type: 'Ready', status: 'False' },
        ],
      })
    ).toBe('False');
  });

  it('returns undefined when no readiness condition is reported', () => {
    expect(inventoryReadyStatus({ conditions: [{ type: 'Progressing', status: 'True' }] })).toBe(
      undefined
    );
    expect(inventoryReadyStatus({})).toBe(undefined);
    expect(inventoryReadyStatus(undefined)).toBe(undefined);
  });
});
