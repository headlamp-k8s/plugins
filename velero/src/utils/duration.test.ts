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
import { isGoDuration } from './duration';

describe('isGoDuration', () => {
  test('accepts Go durations used by Velero', () => {
    expect(isGoDuration('0')).toBe(true);
    expect(isGoDuration('720h0m0s')).toBe(true);
    expect(isGoDuration('1h30m')).toBe(true);
    expect(isGoDuration('1.5h')).toBe(true);
    expect(isGoDuration('.5h')).toBe(true);
    expect(isGoDuration('1.s')).toBe(true);
    expect(isGoDuration('1h.5m')).toBe(true);
  });

  test('rejects calendar days and values Go cannot store', () => {
    expect(isGoDuration('30d')).toBe(false);
    expect(isGoDuration('')).toBe(false);
    expect(isGoDuration('-1h')).toBe(false);
    expect(isGoDuration('2562048h')).toBe(false);
    expect(isGoDuration('.s')).toBe(false);
    expect(isGoDuration('1h.m')).toBe(false);
  });
});
