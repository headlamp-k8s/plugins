/*
 * Copyright 2026 The Kubernetes Authors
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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const userSend = vi.hoisted(() => vi.fn());

vi.mock('./chat.js', async importOriginal => ({
  ...(await importOriginal<typeof import('./chat.js')>()),
  createManager: vi.fn(async () => ({ userSend })),
}));

describe('single-query CLI exit status', () => {
  const originalArgs = process.argv;

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('HEADLAMP_AI_MOCK_ALL', '');
    vi.stubEnv('HEADLAMP_AI_AUTO_APPROVE', '');
    vi.stubEnv('HEADLAMP_AI_CONFIG', '');
    process.argv = ['node', 'headlamp-ai', '--provider', 'mock-testing-model', 'Hello'];
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.argv = originalArgs;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    userSend.mockReset();
  });

  it.each([
    { content: 'Hello there', expectedExitCode: 0, error: false },
    { content: 'Invalid provider credentials', expectedExitCode: 1, error: true },
  ])('exits with $expectedExitCode for a response with error=$error', async result => {
    userSend.mockResolvedValue({ role: 'assistant', content: result.content, error: result.error });
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);

    await import('./cli.js');
    await vi.waitFor(() => expect(exit).toHaveBeenCalled());

    expect(exit).toHaveBeenCalledExactlyOnceWith(result.expectedExitCode);
    if (result.error) {
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining(result.content));
      expect(console.log).not.toHaveBeenCalledWith(result.content);
    } else {
      expect(console.log).toHaveBeenCalledWith(result.content);
    }
  });
});
