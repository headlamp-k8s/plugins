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

import { getStatus } from './overviewStatus';

describe('getStatus', () => {
  it('returns Failed when a failed condition is true', () => {
    expect(
      getStatus({
        status: {
          conditions: [
            { type: 'Created', status: 'True' },
            { type: 'Failed', status: 'True' },
          ],
        },
      })
    ).toBe('Failed');
  });

  it('returns Running when a ready condition is true', () => {
    expect(
      getStatus({
        status: {
          conditions: [{ type: 'Ready', status: 'True' }],
        },
      })
    ).toBe('Running');
  });

  it('returns phase when no terminal condition matches', () => {
    expect(
      getStatus({
        status: {
          phase: 'Succeeded',
          conditions: [{ type: 'Ready', status: 'False' }],
        },
      })
    ).toBe('Succeeded');
  });

  it('returns the latest true condition when phase is absent', () => {
    expect(
      getStatus({
        status: {
          conditions: [{ type: 'Created', status: 'True' }],
        },
      })
    ).toBe('Created');
  });

  it('returns Pending when the latest condition is not true', () => {
    expect(
      getStatus({
        status: {
          conditions: [{ type: 'Ready', status: 'False' }],
        },
      })
    ).toBe('Pending');
  });

  it('returns Unknown when neither phase nor conditions exist', () => {
    expect(getStatus({ status: {} })).toBe('Unknown');
  });
});
