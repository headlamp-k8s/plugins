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
import { HolmesHealthRequestGate } from './holmesHealthRequestGate';

describe('HolmesHealthRequestGate', () => {
  it('accepts only the most recently started request', () => {
    const gate = new HolmesHealthRequestGate();
    const first = gate.begin();
    const second = gate.begin();

    expect(gate.isCurrent(first)).toBe(false);
    expect(gate.isCurrent(second)).toBe(true);
  });

  it('invalidates a pending request when the user leaves Holmes mode', () => {
    const gate = new HolmesHealthRequestGate();
    const pending = gate.begin();
    gate.invalidate();

    expect(gate.isCurrent(pending)).toBe(false);
  });
});
