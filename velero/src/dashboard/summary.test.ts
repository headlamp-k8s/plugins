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

import { describe, expect, test } from 'vitest';
import {
  countBackupPhases,
  countScheduleHealth,
  countStorageHealth,
  recentFailedItems,
  storageCardColor,
} from './summary';

describe('countBackupPhases', () => {
  test('buckets completed, failed, in-progress, and other', () => {
    const counts = countBackupPhases([
      { name: 'a', namespace: 'velero', phase: 'Completed' },
      { name: 'b', namespace: 'velero', phase: 'Failed' },
      { name: 'c', namespace: 'velero', phase: 'PartiallyFailed' },
      { name: 'd', namespace: 'velero', phase: 'InProgress' },
      { name: 'e', namespace: 'velero', phase: 'Weird' },
    ]);
    expect(counts).toEqual({
      total: 5,
      completed: 1,
      failed: 2,
      inProgress: 1,
      other: 1,
    });
  });
});

describe('countScheduleHealth', () => {
  test('prefers failedValidation and paused over active', () => {
    const counts = countScheduleHealth([
      {
        name: 'ok',
        namespace: 'velero',
        statusDisplay: 'Active',
        isActivelyScheduling: true,
        paused: false,
        isFailedValidation: false,
      },
      {
        name: 'paused',
        namespace: 'velero',
        statusDisplay: 'Paused',
        isActivelyScheduling: false,
        paused: true,
        isFailedValidation: false,
      },
      {
        name: 'bad',
        namespace: 'velero',
        statusDisplay: 'FailedValidation',
        isActivelyScheduling: false,
        paused: true,
        isFailedValidation: true,
      },
      {
        name: 'new',
        namespace: 'velero',
        statusDisplay: 'New',
        isActivelyScheduling: false,
        paused: false,
        isFailedValidation: false,
      },
    ]);
    expect(counts).toEqual({
      total: 4,
      active: 1,
      paused: 1,
      failedValidation: 1,
      other: 1,
    });
  });
});

describe('countStorageHealth', () => {
  test('counts Available and Unavailable', () => {
    expect(
      countStorageHealth([
        { name: 'default', namespace: 'velero', phase: 'Available' },
        { name: 'alt', namespace: 'velero', phase: 'Unavailable' },
        { name: 'new', namespace: 'velero', phase: 'New' },
      ])
    ).toEqual({ total: 3, available: 1, unavailable: 1, other: 1 });
  });
});

describe('storageCardColor', () => {
  test('is success only when every location is available', () => {
    expect(storageCardColor({ total: 2, available: 2, unavailable: 0, other: 0 })).toBe(
      'success.dark'
    );
    expect(storageCardColor({ total: 0, available: 0, unavailable: 0, other: 0 })).toBe(
      'warning.dark'
    );
    expect(storageCardColor({ total: 2, available: 1, unavailable: 0, other: 1 })).toBe(
      'warning.dark'
    );
    expect(storageCardColor({ total: 2, available: 1, unavailable: 1, other: 0 })).toBe(
      'error.main'
    );
  });
});

describe('recentFailedItems', () => {
  test('returns newest failed items first and respects limit', () => {
    const items = recentFailedItems(
      [
        {
          name: 'old',
          namespace: 'velero',
          phase: 'Failed',
          timestamp: '2026-11-01T00:00:00Z',
        },
        {
          name: 'ok',
          namespace: 'velero',
          phase: 'Completed',
          timestamp: '2026-11-10T00:00:00Z',
        },
        {
          name: 'new',
          namespace: 'velero',
          phase: 'PartiallyFailed',
          timestamp: '2026-11-09T00:00:00Z',
        },
      ],
      1
    );
    expect(items.map(i => i.name)).toEqual(['new']);
  });
});
