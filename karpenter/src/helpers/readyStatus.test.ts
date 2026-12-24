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

import { getReadyStatus } from './readyStatus';

const withConditions = (conditions: any[]) => ({ jsonData: { status: { conditions } } });

describe('getReadyStatus', () => {
  it('returns "-" when the resource has no status at all', () => {
    expect(getReadyStatus({})).toBe('-');
    expect(getReadyStatus({ jsonData: {} })).toBe('-');
    expect(getReadyStatus({ jsonData: { status: {} } })).toBe('-');
  });

  it('returns "-" when there is no Ready condition yet', () => {
    expect(getReadyStatus(withConditions([]))).toBe('-');
    expect(getReadyStatus(withConditions([{ type: 'Launched', status: 'True' }]))).toBe('-');
  });

  it('returns "Ready" when the Ready condition is True', () => {
    expect(getReadyStatus(withConditions([{ type: 'Ready', status: 'True' }]))).toBe('Ready');
  });

  it('returns "Not Ready" only when the Ready condition is False', () => {
    expect(getReadyStatus(withConditions([{ type: 'Ready', status: 'False' }]))).toBe('Not Ready');
  });

  it('returns "Reconciling" while the Ready condition is Unknown', () => {
    expect(getReadyStatus(withConditions([{ type: 'Ready', status: 'Unknown' }]))).toBe(
      'Reconciling…'
    );
    expect(getReadyStatus(withConditions([{ type: 'Ready' }]))).toBe('Reconciling…');
  });

  it('picks the Ready condition out of a list of conditions', () => {
    const resource = withConditions([
      { type: 'Launched', status: 'True' },
      { type: 'Ready', status: 'Unknown' },
      { type: 'Drifted', status: 'False' },
    ]);
    expect(getReadyStatus(resource)).toBe('Reconciling…');
  });

  it('runs the labels through the translator when one is given', () => {
    const t = (key: string) => `translated:${key}`;
    expect(getReadyStatus(withConditions([{ type: 'Ready', status: 'True' }]), t)).toBe(
      'translated:Ready'
    );
    expect(getReadyStatus(withConditions([{ type: 'Ready', status: 'Unknown' }]), t)).toBe(
      'translated:Reconciling…'
    );
  });

  it('does not translate the placeholder for a missing condition', () => {
    const t = (key: string) => `translated:${key}`;
    expect(getReadyStatus({}, t)).toBe('-');
  });
});
