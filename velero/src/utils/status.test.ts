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
import { getBackupStatusColor, getDataMovementStatusColor, getScheduleStatusColor } from './status';

describe('getBackupStatusColor', () => {
  test('maps nonterminal phases to warning', () => {
    for (const phase of [
      'Queued',
      'ReadyToStart',
      'WaitingForPluginOperations',
      'Finalizing',
      'InProgress',
      'New',
    ]) {
      expect(getBackupStatusColor(phase)).toBe('warning');
    }
  });

  test('maps partially-failed plugin/finalizing phases to error', () => {
    expect(getBackupStatusColor('WaitingForPluginOperationsPartiallyFailed')).toBe('error');
    expect(getBackupStatusColor('FinalizingPartiallyFailed')).toBe('error');
    expect(getBackupStatusColor('PartiallyFailed')).toBe('error');
  });
});

describe('getScheduleStatusColor', () => {
  test('maps Active and FailedValidation', () => {
    expect(getScheduleStatusColor('Active')).toBe('success');
    expect(getScheduleStatusColor('FailedValidation')).toBe('error');
  });
});

describe('getDataMovementStatusColor', () => {
  test('maps every data mover phase', () => {
    const want: Record<string, string> = {
      New: 'warning',
      Accepted: 'warning',
      Prepared: 'warning',
      InProgress: 'warning',
      Canceling: 'warning',
      Canceled: 'error',
      Completed: 'success',
      Failed: 'error',
    };
    for (const [phase, color] of Object.entries(want)) {
      expect(getDataMovementStatusColor(phase), phase).toBe(color);
    }
  });

  test('leaves unknown phases neutral', () => {
    expect(getDataMovementStatusColor('')).toBe('');
  });
});
