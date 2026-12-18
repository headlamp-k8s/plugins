/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { describe, expect, it } from 'vitest';
import { isPaused } from './ScalingActions';

function withPausedAnnotation(value?: string): any {
  return {
    jsonData: {
      metadata: {
        annotations: value === undefined ? {} : { 'autoscaling.keda.sh/paused': value },
      },
    },
  };
}

describe('isPaused', () => {
  it('is paused for any value KEDA reads as true', () => {
    for (const value of ['true', 'True', 'TRUE', '1', 't', 'yes', '']) {
      expect(isPaused(withPausedAnnotation(value))).toBe(true);
    }
  });

  it('is not paused for false values or without the annotation', () => {
    for (const value of ['false', 'False', 'FALSE', '0', 'f', 'F']) {
      expect(isPaused(withPausedAnnotation(value))).toBe(false);
    }
    expect(isPaused(withPausedAnnotation())).toBe(false);
  });
});
