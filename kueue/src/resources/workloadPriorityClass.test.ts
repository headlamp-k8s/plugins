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
import { renderDescription, renderPriorityValue } from './workloadPriorityClassFormatters';

describe('WorkloadPriorityClass formatters', () => {
  it('formats priority value correctly preserving 0 and negative integers', () => {
    expect(renderPriorityValue(10000)).toBe(10000);
    expect(renderPriorityValue(0)).toBe(0);
    expect(renderPriorityValue(-50)).toBe(-50);
    expect(renderPriorityValue(undefined)).toBe('-');
    expect(renderPriorityValue(null as any)).toBe('-');
  });

  it('formats description correctly handling empty strings and whitespace', () => {
    expect(renderDescription('Production critical workloads')).toBe(
      'Production critical workloads'
    );
    expect(renderDescription('')).toBe('-');
    expect(renderDescription('   ')).toBe('-');
    expect(renderDescription(undefined)).toBe('-');
  });
});
