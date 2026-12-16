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

import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTestModeCheck } from './testMode';

afterEach(() => vi.unstubAllEnvs());

describe('isTestModeCheck', () => {
  it('enables test mode only for the exact true string', () => {
    vi.stubEnv('VITE_HEADLAMP_AI_TEST', 'true');
    expect(isTestModeCheck()).toBe(true);
  });

  it.each(['false', 'TRUE', '1'])('disables test mode for %s', value => {
    vi.stubEnv('VITE_HEADLAMP_AI_TEST', value);
    expect(isTestModeCheck()).toBe(false);
  });

  it('disables test mode when the variable is absent', () => {
    vi.stubEnv('VITE_HEADLAMP_AI_TEST', undefined);
    expect(isTestModeCheck()).toBe(false);
  });
});
