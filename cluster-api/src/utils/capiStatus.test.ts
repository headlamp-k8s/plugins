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
import { CapiResource, deriveCapiStatus } from './capiStatus';

function withStatus(status: object): CapiResource {
  return { status } as unknown as CapiResource;
}

function withCondition(type: string, status: string): CapiResource {
  return withStatus({ conditions: [{ type, status }] });
}

describe('deriveCapiStatus', () => {
  it('maps each state of the v1beta2 Available condition', () => {
    expect(deriveCapiStatus(withCondition('Available', 'True'))).toBe('success');
    expect(deriveCapiStatus(withCondition('Available', 'False'))).toBe('error');
    expect(deriveCapiStatus(withCondition('Available', 'Unknown'))).toBe('warning');
  });

  it('maps each state of the v1beta1 Ready condition', () => {
    expect(deriveCapiStatus(withCondition('Ready', 'True'))).toBe('success');
    expect(deriveCapiStatus(withCondition('Ready', 'False'))).toBe('error');
    expect(deriveCapiStatus(withCondition('Ready', 'Unknown'))).toBe('warning');
  });

  it('prefers the Available condition over Ready', () => {
    expect(
      deriveCapiStatus(
        withStatus({
          conditions: [
            { type: 'Ready', status: 'True' },
            { type: 'Available', status: 'Unknown' },
          ],
        })
      )
    ).toBe('warning');
  });

  it('falls back to the phase without either condition', () => {
    expect(deriveCapiStatus(withStatus({ phase: 'Provisioned' }))).toBe('success');
    expect(deriveCapiStatus(withStatus({ phase: 'Failed' }))).toBe('error');
    expect(deriveCapiStatus(withStatus({}))).toBeUndefined();
  });
});
