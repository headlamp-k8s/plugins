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

import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MCPClient } from './MCPClient';

// Longer than the 2s restart delay set in serverConfig.ts.
const RESTART_WAIT_MS = 3500;

// A tiny stdio MCP server that logs its pid on every start. `count` also returns structured content.
const SERVER_CODE = `
  require('fs').appendFileSync(process.env.STARTS_LOG, process.pid + '\\n');
  const results = {
    initialize: params => ({
      protocolVersion: params.protocolVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 'test', version: '1.0.0' },
    }),
    'tools/list': () => ({
      tools: ['echo', 'count'].map(name => ({ name, inputSchema: { type: 'object' } })),
    }),
    'tools/call': ({ name }) => ({
      content: [{ type: 'text', text: 'hello' }],
      ...(name === 'count' && { structuredContent: { count: 42 } }),
    }),
  };
  require('readline').createInterface({ input: process.stdin }).on('line', line => {
    const { id, method, params } = JSON.parse(line);
    if (id === undefined) return;
    const reply = results[method]
      ? { result: results[method](params) }
      : { error: { code: -32601, message: 'Method not found' } };
    console.log(JSON.stringify({ jsonrpc: '2.0', id, ...reply }));
  }).on('close', () => process.exit(0));
`;

/** Runs MCPClient against a real server process instead of a mocked adapter. */
describe('MCPClient with a real MCP server', () => {
  let dir: string;
  let client: MCPClient;

  const startedPids = () =>
    fs.readFileSync(path.join(dir, 'starts.log'), 'utf8').trim().split('\n').map(Number);
  const isRunning = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  beforeEach(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-client-'));
    const server = {
      name: 'local',
      command: process.execPath,
      args: ['-e', SERVER_CODE],
      env: { STARTS_LOG: path.join(dir, 'starts.log') },
      enabled: true,
    };
    client = new MCPClient(path.join(dir, 'tools.json'), {
      loadMCPSettings: () => ({ enabled: true, servers: [server] }),
      saveMCPSettings: () => {},
    });
    await client.initialize();
  });

  afterEach(async () => {
    await client.cleanup();
    startedPids()
      .filter(isRunning)
      .forEach(pid => process.kill(pid));
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('runs tools by their server__tool name', async () => {
    const result = await client.executeTool('local__echo', {}, 'call-1');

    expect(result).toMatchObject({ success: true, result: 'hello' });
  });

  it('keeps structured content in tool results', async () => {
    const result = await client.executeTool('local__count', {}, 'call-1');

    expect(result).toMatchObject({
      success: true,
      result: [{ type: 'text', text: 'hello', structuredContent: { count: 42 } }],
    });
  });

  it('does not restart the server after cleanup', async () => {
    const before = startedPids();

    await client.cleanup();
    await new Promise(resolve => setTimeout(resolve, RESTART_WAIT_MS));

    expect(startedPids()).toEqual(before);
    expect(before.filter(isRunning)).toEqual([]);
  }, 15000);

  it('restarts the server after a crash', async () => {
    const before = startedPids();

    before.filter(isRunning).forEach(pid => process.kill(pid, 'SIGKILL'));

    await vi.waitFor(() => expect(startedPids().length).toBeGreaterThan(before.length), {
      timeout: 10000,
      interval: 100,
    });
  }, 15000);
});
