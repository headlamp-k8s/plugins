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
import { commitPendingValue, normalizeFreeSoloValues } from './freeSolo';

describe('commitPendingValue', () => {
  test('appends trimmed text that was not confirmed with Enter', () => {
    expect(commitPendingValue(['default'], ' shop ')).toEqual(['default', 'shop']);
  });

  test('leaves the list unchanged for blank or duplicate text', () => {
    expect(commitPendingValue(['shop'], '   ')).toEqual(['shop']);
    expect(commitPendingValue(['shop'], 'shop')).toEqual(['shop']);
  });

  test('trims values already confirmed with Enter or blur', () => {
    expect(commitPendingValue([' kube-system ', ' '], '')).toEqual(['kube-system']);
  });
});

describe('normalizeFreeSoloValues', () => {
  test('trims, drops blanks, and keeps the first of each name', () => {
    expect(normalizeFreeSoloValues([' kube-system ', ' ', 'kube-system', 'default'])).toEqual([
      'kube-system',
      'default',
    ]);
  });
});
