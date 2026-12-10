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

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useInfo } from './useInfo';

const stdoutOff = vi.fn();
const stderrOff = vi.fn();
const scriptOff = vi.fn();

vi.stubGlobal('pluginRunCommand', () => ({
  stdout: { on: vi.fn(), off: stdoutOff },
  stderr: { on: vi.fn(), off: stderrOff },
  on: vi.fn(),
  off: scriptOff,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  Utils: {
    getAppUrl: () => '',
  },
}));

describe('useInfo', () => {
  it('removes child process listeners on unmount', () => {
    const { unmount } = renderHook(() => useInfo());
    unmount();

    expect(stdoutOff).toHaveBeenCalledWith('data', expect.any(Function));
    expect(stderrOff).toHaveBeenCalledWith('data', expect.any(Function));
    expect(scriptOff).toHaveBeenCalledWith('exit', expect.any(Function));
  });
});
