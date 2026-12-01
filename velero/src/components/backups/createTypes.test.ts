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
import { fsBackupChoiceToSpec, isUnavailableStorageLocation } from './createTypes';

describe('fsBackupChoiceToSpec', () => {
  test('omits the field for the server default and sends explicit on or off', () => {
    expect(fsBackupChoiceToSpec('server')).toBeUndefined();
    expect(fsBackupChoiceToSpec('on')).toBe(true);
    expect(fsBackupChoiceToSpec('off')).toBe(false);
  });
});

describe('isUnavailableStorageLocation', () => {
  test('is false for Velero default and for a location still in the list', () => {
    expect(isUnavailableStorageLocation('', ['default'])).toBe(false);
    expect(isUnavailableStorageLocation('default', ['default'])).toBe(false);
  });

  test('is true when the chosen location is no longer discovered', () => {
    expect(isUnavailableStorageLocation('aws', ['default'])).toBe(true);
    expect(isUnavailableStorageLocation('aws', [])).toBe(true);
  });
});
