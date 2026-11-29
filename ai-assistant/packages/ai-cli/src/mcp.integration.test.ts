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
import { initMCPTools } from './mcp.js';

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

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

describe('initMCPTools stdio lifecycle', () => {
  let directory: string;
  let startsPath: string;
  let cleanup: (() => Promise<void>) | undefined;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-cli-lifecycle-'));
    startsPath = path.join(directory, 'starts.jsonl');
    fs.writeFileSync(startsPath, '');
  });

  afterEach(async () => {
    await cleanup?.();
    cleanup = undefined;
    const starts = fs
      .readFileSync(startsPath, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line) as { pid: number });
    for (const { pid } of starts) {
      if (isAlive(pid)) process.kill(pid, 'SIGTERM');
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it(
    'does not restart a server after cleanup',
    async () => {
      const boundModel = { id: 'bound-model' };
      const model = { bindTools: () => boundModel };
      const result = await initMCPTools(model as any, {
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
      });
      cleanup = result.cleanup;

      const readStarts = () =>
        fs
          .readFileSync(startsPath, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map(line => JSON.parse(line) as { pid: number });
      await expect.poll(() => readStarts().length, { timeout: 5000 }).toBe(1);
      expect(result.model).toBe(boundModel);

      await cleanup();
      await new Promise(resolve => setTimeout(resolve, 2500));

      expect(readStarts()).toHaveLength(1);
      expect(readStarts().some(({ pid }) => isAlive(pid))).toBe(false);
    },
    20000
  );
});
