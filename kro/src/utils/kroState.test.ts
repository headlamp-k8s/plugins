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
import { getKroStateStatus } from './kroState';

describe('getKroStateStatus', () => {
  it('shows active states as success', () => {
    expect(getKroStateStatus('Active')).toBe('success');
    expect(getKroStateStatus('ACTIVE')).toBe('success');
  });

  it('shows inactive, error and failed states as errors', () => {
    expect(getKroStateStatus('Inactive')).toBe('error');
    expect(getKroStateStatus('ERROR')).toBe('error');
    expect(getKroStateStatus('FAILED')).toBe('error');
  });

  it('shows other states as warnings', () => {
    expect(getKroStateStatus('IN_PROGRESS')).toBe('warning');
    expect(getKroStateStatus('DELETING')).toBe('warning');
    expect(getKroStateStatus(undefined)).toBe('warning');
  });
});
