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

/**
 * Phase vocabulary shared by PodVolumeBackup, PodVolumeRestore, DataUpload
 * and DataDownload, from the Velero API types.
 */
const DATAMOVER_PHASES = [
  'New',
  'Accepted',
  'Prepared',
  'InProgress',
  'Canceling',
  'Canceled',
  'Completed',
  'Failed',
];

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

describe('getDataMovementStatusColor', () => {
  test('gives every datamover phase a tone', () => {
    for (const phase of DATAMOVER_PHASES) {
      expect(getDataMovementStatusColor(phase), `${phase} has no tone`).not.toBe('');
    }
  });

  test.each([
    ['New', 'warning'],
    ['Accepted', 'warning'],
    ['Prepared', 'warning'],
    ['InProgress', 'warning'],
    ['Canceling', 'warning'],
    ['Canceled', 'error'],
    ['Completed', 'success'],
    ['Failed', 'error'],
  ])('maps %s to %s', (phase, expected) => {
    expect(getDataMovementStatusColor(phase)).toBe(expected);
  });

  test('returns no tone for a phase outside the vocabulary', () => {
    expect(getDataMovementStatusColor('PartiallyFailed')).toBe('');
    expect(getDataMovementStatusColor('')).toBe('');
  });

  test('leaves Unknown neutral', () => {
    // The phase getters in resources/datamovement.ts return 'Unknown' when
    // status.phase is unset, so this is what the tables pass in practice.
    expect(getDataMovementStatusColor('Unknown')).toBe('');
  });
});

describe('getScheduleStatusColor', () => {
  test('maps Active and FailedValidation', () => {
    expect(getScheduleStatusColor('Active')).toBe('success');
    expect(getScheduleStatusColor('FailedValidation')).toBe('error');
  });
});
