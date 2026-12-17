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

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prompts = vi.hoisted(() => [] as string[]);

vi.mock('./chat.js', async importOriginal => {
  const chat = await importOriginal<typeof import('./chat.js')>();
  return {
    ...chat,
    createManager: async (...args: Parameters<typeof chat.createManager>) => {
      const manager = await chat.createManager(...args);
      const model = manager['model'];
      const generate = model._generate.bind(model);
      vi.spyOn(model, '_generate').mockImplementation((messages, options, runManager) => {
        prompts.push(
          ...messages
            .filter(message => message._getType() === 'system')
            .map(message => String(message.content))
        );
        return generate(messages, options, runManager);
      });
      return manager;
    },
  };
});

describe('CLI system prompt', () => {
  const originalArgs = process.argv;
  let directory: string;

  beforeEach(() => {
    vi.resetModules();
    prompts.length = 0;
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-system-prompt-'));
    vi.stubEnv('HEADLAMP_AI_MOCK_ALL', '');
    vi.stubEnv('HEADLAMP_AI_AUTO_APPROVE', '');
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    process.argv = originalArgs;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it.each([
    { configPrompt: undefined, flagPrompt: 'FLAG_SENTINEL', expected: 'FLAG_SENTINEL' },
    { configPrompt: 'CONFIG_SENTINEL', flagPrompt: undefined, expected: 'CONFIG_SENTINEL' },
    { configPrompt: 'CONFIG_SENTINEL', flagPrompt: 'FLAG_SENTINEL', expected: 'FLAG_SENTINEL' },
    { configPrompt: undefined, flagPrompt: undefined, expected: undefined },
  ])('passes $expected to the model while preserving built-in instructions', async testCase => {
    const configPath = path.join(directory, 'config.json');
    fs.writeFileSync(
      configPath,
      JSON.stringify({
        provider: 'mock-testing-model',
        config: {},
        systemPrompt: testCase.configPrompt,
      })
    );
    process.argv = ['node', 'headlamp-ai', '--config', configPath, '--mock-tools'];
    if (testCase.flagPrompt !== undefined) {
      process.argv.push('--system-prompt', testCase.flagPrompt);
    }
    process.argv.push('Hello');
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);

    await import('./cli.js');
    await vi.waitFor(() => expect(exit).toHaveBeenCalled());

    expect(exit).toHaveBeenCalledWith(0);
    const messages = prompts.join('\n');
    expect(messages).toContain('You are an AI assistant for Headlamp');
    if (testCase.expected !== undefined) {
      expect(messages).toContain(testCase.expected);
    }
    if (testCase.flagPrompt) {
      expect(messages).not.toContain('CONFIG_SENTINEL');
    }
    if (testCase.expected === undefined) {
      expect(messages).not.toContain('CUSTOM INSTRUCTIONS');
    }
  });
});
