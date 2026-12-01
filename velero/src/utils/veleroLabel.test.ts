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
import { backupNameLabelSelector, getValidName, restoreNameLabelSelector } from './veleroLabel';

describe('getValidName', () => {
  test('returns short names unchanged', () => {
    expect(getValidName('shop-csi-move-5')).toBe('shop-csi-move-5');
  });

  test('truncates long names with sha256 suffix (Velero GetValidName)', () => {
    const long = 'a'.repeat(70);
    const valid = getValidName(long);
    expect(valid.length).toBe(63);
    expect(valid.startsWith('a'.repeat(57))).toBe(true);
    // SHA-256 of 70×"a" starts with 6bd5e5…
    expect(valid).toBe(`${'a'.repeat(57)}6bd5e5`);
  });
});

describe('label selectors', () => {
  test('backup and restore selectors use valid names', () => {
    expect(backupNameLabelSelector('short')).toBe('velero.io/backup-name=short');
    expect(restoreNameLabelSelector('short')).toBe('velero.io/restore-name=short');
  });
});
