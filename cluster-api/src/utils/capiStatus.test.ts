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

function makeResource(status?: CapiResource['status']): CapiResource {
  return { status } as CapiResource;
}

describe('deriveCapiStatus', () => {
  it.each([
    ['True', 'success'],
    ['False', 'error'],
    ['Unknown', 'warning'],
  ])('maps v1beta2 Available=%s to %s', (condStatus, expected) => {
    const resource = makeResource({
      conditions: [{ type: 'Available', status: condStatus }],
    });
    expect(deriveCapiStatus(resource)).toBe(expected);
  });

  it.each([
    ['True', 'success'],
    ['False', 'error'],
    ['Unknown', 'warning'],
  ])('maps v1beta1 Ready=%s to %s', (condStatus, expected) => {
    const resource = makeResource({
      conditions: [{ type: 'Ready', status: condStatus }],
    });
    expect(deriveCapiStatus(resource)).toBe(expected);
  });

  it('prefers v1beta2 Available over v1beta1 Ready when both exist', () => {
    const resource = makeResource({
      conditions: [
        { type: 'Ready', status: 'True' },
        { type: 'Available', status: 'Unknown' },
      ],
    });
    expect(deriveCapiStatus(resource)).toBe('warning');
  });

  it('falls back to phase when neither Available nor Ready condition is present', () => {
    expect(deriveCapiStatus(makeResource({ phase: 'Provisioned' }))).toBe('success');
    expect(deriveCapiStatus(makeResource({ phase: 'Failed' }))).toBe('error');
    expect(deriveCapiStatus(makeResource({ phase: 'Provisioning' }))).toBe('warning');
  });

  it('returns undefined when status has no conditions or phase', () => {
    expect(deriveCapiStatus(makeResource())).toBeUndefined();
  });
});
