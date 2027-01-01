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

import { execFileSync } from 'child_process';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createManager, query } from './chat.js';

vi.mock('child_process', () => ({
  execFileSync: vi.fn(() => JSON.stringify({ items: [{ metadata: { name: 'real-pod' } }] })),
}));

describe('chat', () => {
  it('exports a query function', () => {
    expect(typeof query).toBe('function');
  });
});

describe('direct Kubernetes tool calls', () => {
  beforeEach(() => vi.clearAllMocks());

  async function callTool(mockTools: boolean, method = 'GET', allowMutations = false) {
    const manager = await createManager(
      'vllm',
      { baseUrl: 'http://localhost:8080', model: 'test' },
      { mockTools, allowMutations }
    );
    await manager['processToolCalls'](
      [
        {
          id: 'test-call',
          type: 'function',
          function: {
            name: 'kubernetes_api_request',
            arguments: JSON.stringify({ url: '/api/v1/pods', method }),
          },
        },
      ],
      { role: 'assistant', content: '' }
    );
    return manager.history.find(message => message.role === 'tool')?.content;
  }

  it('returns fixture data without invoking kubectl when mock tools are enabled', async () => {
    const content = await callTool(true);
    expect(execFileSync).not.toHaveBeenCalled();
    expect(content).toContain('nginx-6d4cf56db6-abc12');
  });

  it('continues using kubectl outside mock mode', async () => {
    expect(await callTool(false)).toContain('real-pod');
    expect(execFileSync).toHaveBeenCalledWith(
      'kubectl',
      ['get', '--raw', '/api/v1/pods'],
      expect.any(Object)
    );
  });

  it('preserves the read-only method restriction in mock mode', async () => {
    expect(await callTool(true, 'DELETE')).toContain('Method DELETE is not allowed');
    expect(execFileSync).not.toHaveBeenCalled();
  });

  it('allows mock mutations without calling kubectl when mutations are enabled', async () => {
    expect(await callTool(true, 'DELETE', true)).toContain('nginx-6d4cf56db6-abc12');
    expect(execFileSync).not.toHaveBeenCalled();
  });
});
