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

import { inlineToolApprovalManager } from '@headlamp-k8s/ai-common/tools/approval/InlineToolApprovalManager';
import { createMockApprovalManager } from '@headlamp-k8s/ai-common/tools/approval/testing/MockApprovalManager';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createManager, query } from './chat.js';

describe('chat', () => {
  it('exports a query function', () => {
    expect(typeof query).toBe('function');
  });
});

describe('createManager with MCP servers', () => {
  const script = fileURLToPath(new URL('./__fixtures__/echo-mcp-server.mjs', import.meta.url));
  const mcp = {
    enabled: true,
    servers: [{ name: 'echo', command: process.execPath, args: [script], enabled: true }],
  };
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    await Promise.all(cleanups.splice(0).map(cleanup => cleanup()));
    inlineToolApprovalManager.setApprovalHandler(null);
    vi.restoreAllMocks();
  });

  /** Creates a session whose model first asks to run echo__echo, then answers. */
  async function createSession() {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const manager = await createManager(
      'openai',
      { apiKey: 'sk-test', model: 'gpt-4o' },
      { mcp, onCleanup: cleanup => cleanups.push(cleanup) }
    );
    const model = {
      invoke: vi
        .fn()
        .mockResolvedValueOnce({
          content: '',
          tool_calls: [{ id: 'call-1', name: 'echo__echo', args: { text: 'hi' } }],
        })
        .mockResolvedValue({ content: 'All done.', tool_calls: [] }),
      stream: async function* () {},
    };
    const internals = manager as unknown as Record<string, unknown>;
    internals.model = model;
    internals.boundModel = model;
    return manager;
  }

  /** The registered echo__echo tool, with its invoke method watched. */
  const watchEchoTool = (manager: Awaited<ReturnType<typeof createSession>>) => {
    const extraTools = (
      manager as unknown as { extraTools: Map<string, { invoke: (input: unknown) => unknown }> }
    ).extraTools;
    return vi.spyOn(extraTools.get('echo__echo')!, 'invoke');
  };

  it('registers the MCP tools next to the kubectl tool', async () => {
    const manager = await createSession();
    const extraTools = (manager as unknown as { extraTools: Map<string, unknown> }).extraTools;
    expect([...extraTools.keys()].sort()).toEqual(['echo__echo', 'kubernetes_api_request']);
  });

  it('runs an MCP tool call once the user approves it', async () => {
    const onRequestApproval = vi.fn();
    inlineToolApprovalManager.setApprovalHandler(
      createMockApprovalManager({ mode: 'approve-all', onRequestApproval })
    );
    const manager = await createSession();

    const echo = watchEchoTool(manager);

    expect(await query(manager, 'echo hi')).toBe('All done.');

    expect(onRequestApproval).toHaveBeenCalledOnce();
    expect(onRequestApproval.mock.calls[0][0][0].name).toBe('echo__echo');
    expect(echo).toHaveBeenCalledOnce();
    expect(echo).toHaveBeenCalledWith({ text: 'hi' });
    expect(JSON.stringify(await echo.mock.results[0].value)).toContain('echo: hi');
  });

  it('does not run an MCP tool call the user denies', async () => {
    inlineToolApprovalManager.setApprovalHandler(createMockApprovalManager({ mode: 'deny-all' }));
    const manager = await createSession();

    const echo = watchEchoTool(manager);

    await query(manager, 'echo hi');

    expect(echo).not.toHaveBeenCalled();
  });
});
