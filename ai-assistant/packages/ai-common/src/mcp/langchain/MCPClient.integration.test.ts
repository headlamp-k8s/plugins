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

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MCPSettingsProvider } from './MCPClient';
import { MCPClient } from './MCPClient';

const restartDelayMs = 2000;
const serverCode = `
  const fs = require('node:fs');
  const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
  const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
  const { z } = require('zod');
  fs.appendFileSync(process.env.MCP_TEST_STARTS, JSON.stringify({ pid: process.pid }) + '\\n');
  const server = new McpServer({ name: 'restart-test', version: '1.0.0' });
  server.registerTool('echo', { inputSchema: { value: z.number() } }, async ({ value }) => ({
    content: [{ type: 'text', text: String(value) }],
  }));
  server.connect(new StdioServerTransport()).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
`;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

describe.sequential('MCPClient stdio lifecycle', () => {
  let directory: string;
  let startsPath: string;
  let client: MCPClient | undefined;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-client-lifecycle-'));
    startsPath = path.join(directory, 'starts.jsonl');
    fs.writeFileSync(startsPath, '');
  });

  afterEach(async () => {
    await client?.cleanup();
    client = undefined;
    for (const { pid } of readStarts()) {
      if (isAlive(pid)) process.kill(pid, 'SIGTERM');
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });

  function readStarts(): Array<{ pid: number }> {
    return fs
      .readFileSync(startsPath, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line));
  }

  function makeProvider(): MCPSettingsProvider {
    return {
      loadMCPSettings: () => ({
        enabled: true,
        servers: [
          {
            name: 'local',
            command: process.execPath,
            args: ['-e', serverCode],
            env: { MCP_TEST_STARTS: startsPath },
            enabled: true,
          },
        ],
      }),
      saveMCPSettings: () => {},
    };
  }

  function makeTwoServerProvider(): MCPSettingsProvider {
    return {
      loadMCPSettings: () => ({
        enabled: true,
        servers: [
          {
            name: 'local-1',
            command: process.execPath,
            args: ['-e', serverCode],
            env: { MCP_TEST_STARTS: startsPath },
            enabled: true,
          },
          {
            name: 'local-2',
            command: process.execPath,
            args: ['-e', serverCode],
            env: { MCP_TEST_STARTS: startsPath },
            enabled: true,
          },
        ],
      }),
      saveMCPSettings: () => {},
    };
  }

  it(
    'restarts after an unexpected exit but not after intentional cleanup',
    async () => {
      client = new MCPClient(path.join(directory, 'tools.json'), makeProvider());
      await client.initialize();
      expect(readStarts()).toHaveLength(1);

      process.kill(readStarts()[0].pid, 'SIGTERM');
      await expect.poll(() => readStarts().length, { timeout: 5000 }).toBe(2);

      await client.cleanup();
      await sleep(restartDelayMs + 500);

      expect(readStarts()).toHaveLength(2);
      expect(readStarts().some(({ pid }) => isAlive(pid))).toBe(false);
    },
    20000
  );

  it(
    'does not recreate a server when cleanup interrupts a pending restart',
    async () => {
      client = new MCPClient(path.join(directory, 'tools.json'), makeProvider());
      await client.initialize();
      expect(readStarts()).toHaveLength(1);

      process.kill(readStarts()[0].pid, 'SIGTERM');
      await sleep(100);
      await client.cleanup();
      await sleep(restartDelayMs + 500);

      expect(readStarts()).toHaveLength(1);
    },
    20000
  );

  it(
    'does not leave orphaned processes when cleanup runs while another server reconnects',
    async () => {
      client = new MCPClient(path.join(directory, 'tools.json'), makeTwoServerProvider());
      await client.initialize();
      expect(readStarts()).toHaveLength(2);

      process.kill(readStarts()[0].pid, 'SIGTERM');
      await sleep(100);
      await client.cleanup();
      await sleep(restartDelayMs + 500);

      expect(readStarts().some(({ pid }) => isAlive(pid))).toBe(false);
    },
    20000
  );
});
