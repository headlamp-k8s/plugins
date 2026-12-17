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
import { PAUSED_ANNOTATION } from '../../resources/common';
import { CAPI_ERROR_DEFINITIONS } from './capiErrorDefinitions';

describe('CAPI_ERROR_DEFINITIONS paused matchers', () => {
  const pausedDef = CAPI_ERROR_DEFINITIONS.find(def => def.id === 'cluster-paused');
  const hookDef = CAPI_ERROR_DEFINITIONS.find(def => def.id === 'machine-deletion-hook-failed');

  it('matches cluster-paused for empty and custom paused annotation values', () => {
    expect(
      pausedDef?.matcher.customMatcher?.({
        metadata: { annotations: { [PAUSED_ANNOTATION]: '' } },
      })
    ).toBe(true);
    expect(
      pausedDef?.matcher.customMatcher?.({
        metadata: { annotations: { [PAUSED_ANNOTATION]: 'maintenance' } },
      })
    ).toBe(true);
    expect(
      pausedDef?.matcher.customMatcher?.({
        metadata: { annotations: {} },
      })
    ).toBe(false);
  });

  it('matches machine-deletion-hook-failed when paused annotation is an empty string', () => {
    expect(
      hookDef?.matcher.customMatcher?.({
        metadata: { annotations: { [PAUSED_ANNOTATION]: '' } },
      })
    ).toBe(true);
  });
});
