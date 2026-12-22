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

import type { MCPServer, MCPSettings } from '@headlamp-k8s/ai-common/mcp/types';
import { fileURLToPath } from 'url';
import { describe, expect, it, vi } from 'vitest';
import {
  buildMCPServerConnections,
  getAutoApprovedMCPServers,
  getEnabledMCPServers,
  loadMCPTools,
  type MCPClientLike,
} from './mcp.js';

const server = (overrides: Partial<MCPServer> = {}): MCPServer => ({
  name: 'srv',
  command: 'node',
  args: ['server.js'],
  enabled: true,
  ...overrides,
});

describe('getEnabledMCPServers', () => {
  it('returns nothing when settings are missing or MCP is disabled', () => {
    expect(getEnabledMCPServers(undefined)).toEqual([]);
    expect(getEnabledMCPServers({ enabled: false, servers: [server()] })).toEqual([]);
  });

  it('keeps only enabled servers that have a name and a command', () => {
    const settings: MCPSettings = {
      enabled: true,
      servers: [
        server({ name: 'on' }),
        server({ name: 'off', enabled: false }),
        server({ name: '' }),
        server({ name: 'nocmd', command: '' }),
      ],
    };
    expect(getEnabledMCPServers(settings).map(s => s.name)).toEqual(['on']);
  });

  it('tolerates a settings file without a servers list', () => {
    expect(getEnabledMCPServers({ enabled: true } as unknown as MCPSettings)).toEqual([]);
  });

  it('rejects ambiguous server names containing "__" and duplicates', () => {
    const settings: MCPSettings = {
      enabled: true,
      servers: [
        server({ name: 'prod', autoApprove: true }),
        server({ name: 'prod__restricted' }),
        server({ name: 'prod' }),
      ],
    };
    expect(getEnabledMCPServers(settings).map(s => s.name)).toEqual(['prod']);
    expect(getAutoApprovedMCPServers(settings)).toEqual(['prod']);
  });
});

describe('getAutoApprovedMCPServers', () => {
  it('lists enabled servers marked autoApprove', () => {
    const settings: MCPSettings = {
      enabled: true,
      servers: [
        server({ name: 'trusted', autoApprove: true }),
        server({ name: 'asks' }),
        server({ name: 'disabled', enabled: false, autoApprove: true }),
      ],
    };
    expect(getAutoApprovedMCPServers(settings)).toEqual(['trusted']);
    expect(getAutoApprovedMCPServers({ ...settings, enabled: false })).toEqual([]);
  });
});

describe('buildMCPServerConnections', () => {
  it('builds stdio connections with the server environment merged over the CLI environment', () => {
    process.env.HEADLAMP_MCP_TEST_INHERITED = 'inherited';
    const connections = buildMCPServerConnections([
      server({ name: 'a', env: { TOKEN: 'abc' }, args: ['--x'] }),
      server({ name: 'b', args: undefined as unknown as string[] }),
    ]);
    delete process.env.HEADLAMP_MCP_TEST_INHERITED;

    expect(connections.a).toMatchObject({ transport: 'stdio', command: 'node', args: ['--x'] });
    expect(connections.a.env.TOKEN).toBe('abc');
    expect(connections.a.env.HEADLAMP_MCP_TEST_INHERITED).toBe('inherited');
    expect(connections.b.args).toEqual([]);
  });

  it('resolves the current cluster and environment path placeholders', () => {
    const userProfile = (process.env.USERPROFILE || process.env.HOME || '').replace(/\\/g, '/');
    const connections = buildMCPServerConnections(
      [server({ args: ['--kube-context', 'HEADLAMP_CURRENT_CLUSTER', '%USERPROFILE%/mcp'] })],
      'headlamp-current'
    );

    expect(connections.srv.args).toEqual([
      '--kube-context',
      'headlamp-current',
      `${userProfile}/mcp`,
    ]);
  });
});

describe('loadMCPTools', () => {
  const settings: MCPSettings = { enabled: true, servers: [server({ name: 'srv' })] };

  const fakeClient = (overrides: Partial<MCPClientLike> = {}): MCPClientLike => ({
    getTools: async () => [{ name: 'srv__ping', invoke: async () => 'pong' }],
    close: vi.fn(async () => {}),
    ...overrides,
  });

  it('does not create a client when MCP is disabled or has no servers', async () => {
    const createClient = vi.fn();
    for (const value of [
      undefined,
      { enabled: false, servers: [server()] },
      { enabled: true, servers: [] },
    ]) {
      const result = await loadMCPTools(value, { createClient });
      expect(result.tools).toEqual([]);
      await result.cleanup();
    }
    expect(createClient).not.toHaveBeenCalled();
  });

  it('returns the tools of the started servers', async () => {
    const client = fakeClient();
    const result = await loadMCPTools(settings, { createClient: () => client });
    expect(result.tools.map(t => t.name)).toEqual(['srv__ping']);
    expect(result.serverNames).toEqual(['srv']);
  });

  it('stops the client once, even if cleanup is called twice', async () => {
    const client = fakeClient();
    const result = await loadMCPTools(settings, { createClient: () => client });
    await result.cleanup();
    await result.cleanup();
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('swallows errors from closing the client', async () => {
    const client = fakeClient({ close: async () => Promise.reject(new Error('boom')) });
    const result = await loadMCPTools(settings, { createClient: () => client });
    await expect(result.cleanup()).resolves.toBeUndefined();
  });

  it('closes the client and returns no tools when no server provides any', async () => {
    const client = fakeClient({ getTools: async () => [] });
    const result = await loadMCPTools(settings, { createClient: () => client });
    expect(result.tools).toEqual([]);
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('warns and returns no tools when loading throws', async () => {
    const client = fakeClient({ getTools: async () => Promise.reject(new Error('spawn failed')) });
    const onWarning = vi.fn();
    const result = await loadMCPTools(settings, { createClient: () => client, onWarning });
    expect(result.tools).toEqual([]);
    expect(onWarning).toHaveBeenCalledWith('Could not load MCP tools: spawn failed');
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('reports a server that fails to start and keeps the others', async () => {
    const onWarning = vi.fn();
    const result = await loadMCPTools(
      { enabled: true, servers: [server({ name: 'good' }), server({ name: 'bad' })] },
      {
        onWarning,
        createClient: (_connections, onConnectionError) => {
          onConnectionError({ serverName: 'bad', error: new Error('ENOENT') });
          return fakeClient({
            getTools: async () => [{ name: 'good__ping', invoke: async () => 'pong' }],
          });
        },
      }
    );
    expect(onWarning).toHaveBeenCalledWith('MCP server "bad" failed to start: ENOENT');
    expect(result.tools.map(t => t.name)).toEqual(['good__ping']);
    expect(result.serverNames).toEqual(['good']);
  });
});

describe('loadMCPTools with a real stdio MCP server', () => {
  it('starts the server, exposes a prefixed tool, runs it and stops the server', async () => {
    const script = fileURLToPath(new URL('./__fixtures__/echo-mcp-server.mjs', import.meta.url));
    const warnings: string[] = [];
    const result = await loadMCPTools(
      {
        enabled: true,
        servers: [server({ name: 'echo', command: process.execPath, args: [script] })],
      },
      { onWarning: message => warnings.push(message) }
    );
    try {
      expect(warnings).toEqual([]);
      expect(result.tools.map(t => t.name)).toEqual(['echo__echo']);
      expect(result.serverNames).toEqual(['echo']);
      const output = await result.tools[0].invoke({ text: 'hello' });
      expect(JSON.stringify(output)).toContain('echo: hello');
    } finally {
      await result.cleanup();
    }
  });

  it('warns about a server whose command cannot start and still returns', async () => {
    const warnings: string[] = [];
    const result = await loadMCPTools(
      {
        enabled: true,
        servers: [server({ name: 'missing', command: 'headlamp-no-such-command', args: [] })],
      },
      { onWarning: message => warnings.push(message) }
    );
    expect(result.tools).toEqual([]);
    expect(warnings.length).toBeGreaterThan(0);
    await result.cleanup();
  });
});
