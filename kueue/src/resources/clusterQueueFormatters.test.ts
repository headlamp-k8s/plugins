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

import { describe, expect, it } from 'vitest';
import { renderFlavorFungibility } from './clusterQueueFormatters';

describe('renderFlavorFungibility', () => {
  it("returns '-' when flavorFungibility is undefined", () => {
    expect(renderFlavorFungibility(undefined)).toBe('-');
  });

  it("returns '-' when flavorFungibility is an empty object", () => {
    expect(renderFlavorFungibility({})).toBe('-');
  });

  it('formats a single configured field', () => {
    expect(renderFlavorFungibility({ whenCanBorrow: 'Borrow' })).toBe('When can borrow: Borrow');
  });

  it('formats all three fields joined by semicolons', () => {
    expect(
      renderFlavorFungibility({
        whenCanBorrow: 'Borrow',
        whenCanPreempt: 'Preempt',
        preference: 'BorrowPreferEmpty',
      })
    ).toBe('When can borrow: Borrow; When can preempt: Preempt; Preference: BorrowPreferEmpty');
  });
});
