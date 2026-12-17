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
import { hasPausedAnnotation, PAUSED_ANNOTATION } from './common';

describe('hasPausedAnnotation', () => {
  it('returns true whenever the paused annotation key is present with any non-nullish value', () => {
    expect(hasPausedAnnotation({ metadata: { annotations: { [PAUSED_ANNOTATION]: '' } } })).toBe(
      true
    );
    expect(
      hasPausedAnnotation({ metadata: { annotations: { [PAUSED_ANNOTATION]: 'true' } } })
    ).toBe(true);
    expect(
      hasPausedAnnotation({ metadata: { annotations: { [PAUSED_ANNOTATION]: 'maintenance' } } })
    ).toBe(true);
    expect(
      hasPausedAnnotation({ metadata: { annotations: { [PAUSED_ANNOTATION]: 'false' } } })
    ).toBe(true);
  });

  it('returns false when the annotation is absent, undefined, or null', () => {
    expect(hasPausedAnnotation(undefined)).toBe(false);
    expect(hasPausedAnnotation({ metadata: {} })).toBe(false);
    expect(hasPausedAnnotation({ metadata: { annotations: {} } })).toBe(false);
    expect(
      hasPausedAnnotation({ metadata: { annotations: { [PAUSED_ANNOTATION]: undefined } } })
    ).toBe(false);
    expect(hasPausedAnnotation({ metadata: { annotations: { [PAUSED_ANNOTATION]: null } } })).toBe(
      false
    );
  });
});
