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
  buildScheduleBackupLabelSelector,
  NO_MATCH_SCHEDULE_BACKUP_SELECTOR,
  VELERO_SCHEDULE_NAME_LABEL,
} from './backupQuery';

describe('buildScheduleBackupLabelSelector', () => {
  test('returns a valid contradictory no-match selector when there are no schedules', () => {
    expect(buildScheduleBackupLabelSelector([])).toBe(NO_MATCH_SCHEDULE_BACKUP_SELECTOR);
    expect(buildScheduleBackupLabelSelector(['', ''])).toBe(NO_MATCH_SCHEDULE_BACKUP_SELECTOR);
    expect(NO_MATCH_SCHEDULE_BACKUP_SELECTOR).toContain(`${VELERO_SCHEDULE_NAME_LABEL}=`);
    expect(NO_MATCH_SCHEDULE_BACKUP_SELECTOR).toContain(',');
    // Label values must be valid Kubernetes tokens (no leading/trailing underscores).
    expect(NO_MATCH_SCHEDULE_BACKUP_SELECTOR).toMatch(
      /=headlamp-none-a,velero\.io\/schedule-name=headlamp-none-b$/
    );
  });

  test('builds an in() selector for schedule names', () => {
    expect(buildScheduleBackupLabelSelector(['daily', 'weekly'])).toBe(
      `${VELERO_SCHEDULE_NAME_LABEL} in (daily,weekly)`
    );
  });

  test('dedupes and sorts schedule names for a stable selector', () => {
    expect(buildScheduleBackupLabelSelector(['weekly', 'daily', 'daily'])).toBe(
      `${VELERO_SCHEDULE_NAME_LABEL} in (daily,weekly)`
    );
  });

  test('quotes unusual schedule names', () => {
    expect(buildScheduleBackupLabelSelector(['weird name'])).toBe(
      `${VELERO_SCHEDULE_NAME_LABEL} in ("weird name")`
    );
  });
});
