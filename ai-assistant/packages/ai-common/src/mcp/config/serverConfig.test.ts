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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MCPSettings } from '../types';
import {
  convertExternalMcpConfig,
  detectMcpConfigFormat,
  expandEnvAndResolvePaths,
  getKnownMcpConfigFilePaths,
  hasClusterDependentServers,
  makeMcpServers,
  normalizeMcpSettings,
  settingsChanges,
  summarizeMcpToolStateChanges,
  validateToolArgs,
} from './serverConfig';

describe('expandEnvAndResolvePaths', () => {
  beforeEach(() => {
    // Ensure predictable environment vars
    process.env.APPDATA = process.env.APPDATA || '';
    process.env.LOCALAPPDATA = process.env.LOCALAPPDATA || '';
  });

  it('replaces HEADLAMP_CURRENT_CLUSTER with cluster', () => {
    const result = expandEnvAndResolvePaths(['connect HEADLAMP_CURRENT_CLUSTER'], 'my-current');
    expect(result).toEqual(['connect my-current']);
  });

  it('replaces %APPDATA% and %LOCALAPPDATA% with environment values', () => {
    process.env.APPDATA = '/some/appdata';
    process.env.LOCALAPPDATA = '/some/localappdata';

    const result = expandEnvAndResolvePaths(['%APPDATA%/file', '%LOCALAPPDATA%\\other']);

    if (process.platform === 'win32') {
      expect(result).toEqual(['/some/appdata/file', '/some/localappdata/other']);
    } else {
      // on non-windows we expect backslashes to be preserved here
      expect(result).toEqual(['/some/appdata/file', '/some/localappdata\\other']);
    }
  });

  it('converts backslashes to forward slashes on win32', () => {
    const result = expandEnvAndResolvePaths(
      ['C:\\path\\to\\file', 'nochange/needed'],
      null,
      'win32'
    );
    expect(result).toEqual(['C:/path/to/file', 'nochange/needed']);
  });

  it('handles docker bind src path conversion on Windows', () => {
    const arg = 'type=bind,src=C:\\path\\to\\dir,dst=/data';
    const result = expandEnvAndResolvePaths([arg], null, 'win32');
    // allow a possible current-working-directory prefix (seen on some environments),
    // but ensure the drive letter path was converted to /c/path/to/dir or kept as C:/path/to/dir
    expect(result[0]).toMatch(
      /type=bind,src=(?:.*(?:\/c\/path\/to\/dir|\/[A-Za-z]:\/path\/to\/dir)),dst=\/data/
    );
  });

  it('does not alter docker bind src path on non-Windows', () => {
    const arg = 'type=bind,src=/home/user/dir,dst=/data';
    const result = expandEnvAndResolvePaths([arg], null, 'linux');
    expect(result).toEqual([arg]);
  });

  it('preserves commas inside Docker destination paths', () => {
    const arg = 'type=bind,src=/home/user/dir,dst=/data,with,commas';
    expect(expandEnvAndResolvePaths([arg], null, 'linux')).toEqual([arg]);
  });

  it.each(['linux', 'win32'])('preserves empty Docker mount paths on %s', platform => {
    const args = ['type=bind,src=,dst=/data', 'type=bind,src=/source,dst='];
    expect(expandEnvAndResolvePaths(args, null, platform)).toEqual(args);
  });

  it('normalizes docker bind args to the first src/dst pair', () => {
    expect(
      expandEnvAndResolvePaths(['--mount=type=bind,src=/a,b,dst=/c,dst=/d'], null, 'linux')
    ).toEqual(['type=bind,src=/a,b,dst=/c,dst=/d']);
    expect(expandEnvAndResolvePaths(['type=bind,src=/a,dst='], null, 'linux')).toEqual([
      'type=bind,src=/a,dst=',
    ]);
  });

  it('parses docker bind args in linear time', () => {
    const arg = 'type=bind,src='.repeat(50_000);
    const start = performance.now();
    expect(expandEnvAndResolvePaths([arg], null, 'linux')).toEqual([arg]);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('uses empty environment values when process is polyfilled without env', () => {
    const originalProcess = globalThis.process;
    vi.stubGlobal('process', { platform: 'linux', cwd: () => '/tmp' });
    try {
      expect(expandEnvAndResolvePaths(['%USERPROFILE%/%APPDATA%/%LOCALAPPDATA%'])).toEqual(['//']);
    } finally {
      vi.stubGlobal('process', originalProcess);
    }
  });
});

describe('makeMcpServers', () => {
  beforeEach(() => {
    // ensure predictable env for merging tests
    process.env.TEST_ORIG_ENV = 'orig';
  });

  afterEach(() => {
    delete process.env.TEST_ORIG_ENV;
  });

  it('returns empty when settings are null', () => {
    const result = makeMcpServers(null, ['cluster1']);
    expect(result).toEqual({});
  });

  it('builds an empty merged environment when process is polyfilled without env', () => {
    const originalProcess = globalThis.process;
    vi.stubGlobal('process', { platform: 'linux', cwd: () => '/tmp' });
    try {
      const result = makeMcpServers(
        {
          enabled: true,
          servers: [{ name: 'server', command: 'cmd', args: [], enabled: true }],
        },
        []
      );
      expect(result.server.env).toEqual({});
    } finally {
      vi.stubGlobal('process', originalProcess);
    }
  });

  it('returns empty when mcp is disabled or has no servers', () => {
    expect(makeMcpServers({ enabled: false, servers: [] }, ['c'])).toEqual({});
    expect(makeMcpServers({ enabled: true, servers: [] }, ['c'])).toEqual({});
  });

  it('filters out disabled or invalid servers and builds server entries', () => {
    const mcpSettings = {
      enabled: true,
      servers: [
        {
          name: 'valid',
          command: 'cmd',
          args: ['arg1'],
          enabled: true,
          env: { MCP_VAR: 'mcp' },
        },
        {
          name: 'disabled',
          command: 'cmd',
          args: [],
          enabled: false,
        },
        {
          // missing command
          name: 'nocmd',
          command: '',
          args: [],
          enabled: true,
        },
        {
          // missing name
          name: '',
          command: 'cmd',
          args: [],
          enabled: true,
        },
      ],
    };

    const result = makeMcpServers(mcpSettings, ['clusterA']);

    expect(result).toHaveProperty('valid');
    expect(Object.keys(result)).toEqual(['valid']);

    const entry = result['valid'];
    expect(entry.transport).toBe('stdio');
    expect(entry.command).toBe('cmd');
    expect(entry.args).toEqual(['arg1']);
    // env should include process.env and server.env overrides
    expect(entry.env.MCP_VAR).toBe('mcp');
    expect(entry.env.TEST_ORIG_ENV).toBe('orig');
    // restart settings
    expect(entry.restart).toBeDefined();
    expect(entry.restart.enabled).toBe(true);
    expect(entry.restart.maxAttempts).toBe(3);
    expect(entry.restart.delayMs).toBe(2000);
  });

  it('expands HEADLAMP_CURRENT_CLUSTER placeholder using provided clusters[0]', () => {
    const mcpSettings = {
      enabled: true,
      servers: [
        {
          name: 'withCluster',
          command: 'cmd',
          args: ['connect', 'HEADLAMP_CURRENT_CLUSTER'],
          enabled: true,
        },
      ],
    };

    const result = makeMcpServers(mcpSettings, ['my-current-cluster']);

    expect(result).toHaveProperty('withCluster');
    const entry = result['withCluster'];
    expect(entry.args).toEqual(['connect', 'my-current-cluster']);
  });
});

describe('hasClusterDependentServers', () => {
  it('returns false for null settings', () => {
    expect(hasClusterDependentServers(null)).toBe(false);
  });

  it('returns false when no servers use HEADLAMP_CURRENT_CLUSTER', () => {
    const settings = {
      enabled: true,
      servers: [{ name: 's', command: 'cmd', args: ['--foo'], enabled: true }],
    };
    expect(hasClusterDependentServers(settings)).toBe(false);
  });

  it('returns true when an enabled server uses HEADLAMP_CURRENT_CLUSTER', () => {
    const settings = {
      enabled: true,
      servers: [
        {
          name: 's',
          command: 'cmd',
          args: ['--cluster', 'HEADLAMP_CURRENT_CLUSTER'],
          enabled: true,
        },
      ],
    };
    expect(hasClusterDependentServers(settings)).toBe(true);
  });

  it('returns false when only disabled servers use HEADLAMP_CURRENT_CLUSTER', () => {
    const settings = {
      enabled: true,
      servers: [{ name: 's', command: 'cmd', args: ['HEADLAMP_CURRENT_CLUSTER'], enabled: false }],
    };
    expect(hasClusterDependentServers(settings)).toBe(false);
  });
});

describe('settingsChanges', () => {
  it('reports enabling and added servers when current is null', () => {
    const nextSettings = {
      enabled: true,
      servers: [{ name: 's1', command: 'cmd1', args: [], enabled: true }],
    };

    const result = settingsChanges(null, nextSettings);
    expect(result).toContain('• MCP will be ENABLED');
    expect(result).toContain('• ADD server: "s1" (cmd1)');
  });

  it('returns empty array when both current and next settings are null', () => {
    const result = settingsChanges(null, null);
    expect(result).toEqual([]);
  });

  it('reports disabling and removed servers when next is null', () => {
    const current: MCPSettings = {
      enabled: true,
      servers: [
        { name: 's1', command: 'cmd1', args: [], enabled: true },
        { name: 's2', command: 'cmd2', args: [], enabled: true },
      ],
    };

    const result = settingsChanges(current, null);
    expect(result).toContain('• MCP will be DISABLED');
    expect(result).toContain('• REMOVE server: "s1"');
    expect(result).toContain('• REMOVE server: "s2"');
  });

  it('reports disabling when enabled -> disabled and no servers', () => {
    const current = { enabled: true, servers: [] };
    const next = { enabled: false, servers: [] };

    const result = settingsChanges(current, next);
    expect(result).toEqual(['• MCP will be DISABLED']);
  });

  it('detects added, removed and modified servers including command/args/env/enable changes', () => {
    const current: MCPSettings = {
      enabled: true,
      servers: [
        { name: 'keep', command: 'cmd', args: ['a'], enabled: true, env: { X: '1' } },
        { name: 'removed', command: 'rm', args: [], enabled: true },
        { name: 'modified', command: 'old', args: ['one'], enabled: true, env: { A: 'a' } },
      ],
    };

    const next: MCPSettings = {
      enabled: true,
      servers: [
        { name: 'keep', command: 'cmd', args: ['a'], enabled: true, env: { X: '1' } }, // unchanged
        { name: 'added', command: 'new', args: [], enabled: true }, // new
        {
          name: 'modified',
          command: 'newcmd',
          args: ['one', 'two'],
          enabled: false, // toggled
          env: { A: 'b' }, // changed
        },
      ],
    };

    const result = settingsChanges(current, next);

    expect(result).toEqual(
      expect.arrayContaining(['• ADD server: "added" (new)', '• REMOVE server: "removed"'])
    );

    // find the modify message for 'modified' server
    const modifyMsg = result.find(r => r.startsWith('• MODIFY server "modified"'));
    expect(modifyMsg).toBeDefined();
    // should mention enable/disable, command change, args change, and env change
    expect(modifyMsg).toMatch(/enable|disable/);
    expect(modifyMsg).toMatch(/change command: "old" → "newcmd"/);
    expect(modifyMsg).toMatch(/change arguments: \["one"\] → \["one","two"\]/);
    expect(modifyMsg).toMatch(/change environment variables/);
  });

  it('returns empty array when there are no changes', () => {
    const s = {
      enabled: true,
      servers: [{ name: 's', command: 'c', args: ['x'], enabled: true, env: { K: 'v' } }],
    };

    const result = settingsChanges(s, s);
    expect(result).toEqual([]);
  });
});

describe('validateToolArgs', () => {
  it('returns valid when schema is null', () => {
    const res = validateToolArgs(null, { any: 1 });
    expect(res.valid).toBe(true);
    expect(res.error).toBeUndefined();
  });

  it('fails when a required property is missing', () => {
    const schema = {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
      },
    };
    const res = validateToolArgs(schema, {});
    expect(res.valid).toBe(false);
    expect(res.error).toContain("Required parameter 'name'");
  });

  it('fails when property type does not match (number expected)', () => {
    const schema = {
      type: 'object',
      properties: {
        age: { type: 'number' },
      },
    };
    const res = validateToolArgs(schema, { age: 'not-a-number' });
    expect(res.valid).toBe(false);
    expect(res.error).toContain('should be a number');
  });

  it('validates array types correctly', () => {
    const schema = {
      type: 'object',
      properties: {
        items: { type: 'array' },
      },
    };
    const ok = validateToolArgs(schema, { items: [1, 2, 3] });
    expect(ok.valid).toBe(true);

    const notOk = validateToolArgs(schema, { items: 'not-an-array' });
    expect(notOk.valid).toBe(false);
    expect(notOk.error).toContain('should be an array');
  });

  it('validates object types and rejects arrays/null for object type', () => {
    const schema = {
      type: 'object',
      properties: {
        cfg: { type: 'object' },
      },
    };
    expect(validateToolArgs(schema, { cfg: { a: 1 } }).valid).toBe(true);
    const asArray = validateToolArgs(schema, { cfg: [1, 2] });
    expect(asArray.valid).toBe(false);
    expect(asArray.error).toContain('should be an object');
    const asNull = validateToolArgs(schema, { cfg: null });
    expect(asNull.valid).toBe(false);
    expect(asNull.error).toContain('should be an object');
  });

  it('treats unsupported property types as non-fatal and returns valid', () => {
    const schema = {
      type: 'object',
      properties: {
        count: { type: 'integer' }, // unsupported type in validator
      },
    };
    const res = validateToolArgs(schema, { count: 42 });
    expect(res.valid).toBe(true);
    expect(res.error).toBeUndefined();
  });
});

describe('summarizeMcpToolStateChanges', () => {
  it('returns zero changes for identical empty configs', () => {
    const res = summarizeMcpToolStateChanges({}, {});
    expect(res.totalChanges).toBe(0);
    expect(res.summaryText).toBe('');
  });

  it('counts added tools once and shows them in ADD summary', () => {
    const current = {};
    const nw = {
      srv1: {
        'tool-a': { enabled: true },
      },
    };
    const res = summarizeMcpToolStateChanges(current, nw);
    // Each added tool is counted exactly once (not also in enabledTools)
    expect(res.totalChanges).toBe(1);
    expect(res.summaryText).toContain('+ ADD (1)');
    expect(res.summaryText).toContain('tool-a (srv1)');
    expect(res.summaryText).not.toContain('✓ ENABLE');
    expect(res.summaryText).not.toContain('✗ DISABLE');
  });

  it('counts removed tools and shows them in REMOVE summary', () => {
    const current = {
      srv1: {
        'tool-x': { enabled: true },
      },
    };
    const nw = {};
    const res = summarizeMcpToolStateChanges(current, nw);
    // removedTools (1) => total 1
    expect(res.totalChanges).toBe(1);
    expect(res.summaryText).toContain('- REMOVE (1): tool-x (srv1)');
  });

  it('detects enable/disable changes between configs', () => {
    const current = {
      srvA: {
        'tool-1': { enabled: true },
        'tool-2': { enabled: false },
      },
    };
    const nw = {
      srvA: {
        'tool-1': { enabled: false }, // changed to disabled
        'tool-2': { enabled: true }, // changed to enabled
      },
    };
    const res = summarizeMcpToolStateChanges(current, nw);
    // two changes (one disabled, one enabled)
    expect(res.totalChanges).toBe(2);
    expect(res.summaryText).toContain('✓ ENABLE (1): tool-2 (srvA)');
    expect(res.summaryText).toContain('✗ DISABLE (1): tool-1 (srvA)');
    // Ensure ENABLE and DISABLE sections are separated by a blank line
    expect(res.summaryText.split('\n\n').length).toBeGreaterThanOrEqual(2);
  });

  it('aggregates changes across multiple servers', () => {
    const current = {
      s1: { a: { enabled: true } },
      s2: { x: { enabled: false } },
    };
    const nw = {
      s1: { a: { enabled: false }, b: { enabled: true } }, // a->disabled, b added
      s2: {
        /* x removed */
      },
      s3: { y: { enabled: false } }, // new tool, disabled
    };
    const res = summarizeMcpToolStateChanges(current, nw);
    // Each tool is counted once: a (disabled), b (added), x (removed), y (added) => 4
    expect(res.totalChanges).toBe(4);
    expect(res.summaryText).toContain('✗ DISABLE (1)');
    expect(res.summaryText).toContain('+ ADD (2)');
    expect(res.summaryText).toContain('- REMOVE (1)');
    expect(res.summaryText).toContain('b (s1)');
    expect(res.summaryText).toContain('a (s1)');
    expect(res.summaryText).toContain('y (s3)');
    // Added tools must NOT also appear in ENABLE/DISABLE sections
    expect(res.summaryText).not.toContain('✓ ENABLE');
  });

  it('ignores non-enabled metadata-only changes (description/inputSchema)', () => {
    const current = {
      srvM: {
        'tool-meta': { enabled: true, description: 'old', inputSchema: { type: 'string' } },
      },
    };
    const nw = {
      srvM: {
        'tool-meta': { enabled: true, description: 'new', inputSchema: { type: 'string' } },
      },
    };
    const res = summarizeMcpToolStateChanges(current, nw);
    // Only metadata changed; enabled state unchanged => no counted changes
    expect(res.totalChanges).toBe(0);
    expect(res.summaryText).toBe('');
  });

  it('treats missing enabled field as equivalent to true (default-enabled semantics)', () => {
    // Regression: `enabled !== newTool.enabled` would fire when one side has
    // `undefined` and the other has `true`, producing a phantom ENABLE entry.
    const current = {
      srv: {
        // Legacy/older config entry — no enabled field
        'legacy-tool': { usageCount: 0 },
      },
    };
    const nw = {
      srv: {
        // Newer entry with explicit enabled: true — semantically identical
        'legacy-tool': { enabled: true, usageCount: 0 },
      },
    };
    const res = summarizeMcpToolStateChanges(current, nw);
    // undefined and true are both "enabled"; no enable/disable change to report
    expect(res.totalChanges).toBe(0);
    expect(res.summaryText).toBe('');
  });

  it('correctly reports enable when tool goes from explicitly disabled to missing (default-enabled)', () => {
    const current = { srv: { tool: { enabled: false } } };
    const nw = { srv: { tool: { usageCount: 1 } } }; // missing enabled → true
    const res = summarizeMcpToolStateChanges(current, nw);
    expect(res.totalChanges).toBe(1);
    expect(res.summaryText).toContain('✓ ENABLE');
  });
});

describe('detectMcpConfigFormat', () => {
  it('detects headlamp format', () => {
    expect(detectMcpConfigFormat({ enabled: true, servers: [] })).toBe('headlamp');
    expect(detectMcpConfigFormat({ enabled: false, servers: [{ name: 's', command: 'c' }] })).toBe(
      'headlamp'
    );
    expect(detectMcpConfigFormat({ enabled: true })).toBe('headlamp');
    expect(detectMcpConfigFormat({ enabled: false })).toBe('headlamp');
  });

  it('detects claude desktop format', () => {
    expect(
      detectMcpConfigFormat({
        mcpServers: {
          sqlite: { command: 'uvx', args: ['mcp-server-sqlite'] },
        },
      })
    ).toBe('claude');
  });

  it('detects vscode settings format', () => {
    expect(
      detectMcpConfigFormat({
        mcp: {
          servers: {
            fetch: { command: 'docker', args: ['run', '-i'] },
          },
        },
      })
    ).toBe('vscode');
  });

  it('detects servers-map format', () => {
    expect(
      detectMcpConfigFormat({
        servers: {
          fetch: { command: 'docker' },
        },
      })
    ).toBe('servers-map');
    expect(
      detectMcpConfigFormat({
        myserver: { command: 'node', args: ['srv.js'] },
      })
    ).toBe('servers-map');
    // Distinguish server definitions from wrapper objects when server is named mcpServers or servers
    expect(
      detectMcpConfigFormat({
        mcpServers: { command: 'node', args: ['srv.js'] },
        worker: { command: 'python' },
      })
    ).toBe('servers-map');
    expect(
      detectMcpConfigFormat({
        servers: { command: 'node', args: ['srv.js'] },
        worker: { command: 'python' },
      })
    ).toBe('servers-map');
  });

  it('detects servers-array format', () => {
    expect(detectMcpConfigFormat([{ name: 's1', command: 'cmd' }])).toBe('servers-array');
  });

  it('detects unknown format for invalid inputs', () => {
    expect(detectMcpConfigFormat(null)).toBe('unknown');
    expect(detectMcpConfigFormat(123)).toBe('unknown');
    expect(detectMcpConfigFormat('string')).toBe('unknown');
    expect(detectMcpConfigFormat({})).toBe('unknown');
  });
});

describe('normalizeMcpSettings', () => {
  it('normalizes valid headlamp format and trims whitespace', () => {
    const raw = {
      enabled: true,
      servers: [
        {
          name: '  my-server  ',
          command: '  docker  ',
          args: ['run', '-i'],
          env: { KEY: 'VALUE' },
          enabled: true,
          autoApprove: true,
          extraProp: 'ignored',
        },
      ],
      extraGlobal: 'ignored',
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.format).toBe('headlamp');
    expect(result.config).toEqual({
      enabled: true,
      servers: [
        {
          name: 'my-server',
          command: 'docker',
          args: ['run', '-i'],
          env: { KEY: 'VALUE' },
          enabled: true,
          autoApprove: true,
        },
      ],
    });
  });

  it('converts claude desktop format to MCPSettings', () => {
    const raw = {
      mcpServers: {
        sqlite: {
          command: 'uvx',
          args: ['mcp-server-sqlite', '--db-path', '~/test.db'],
          env: { DEBUG: 'true' },
        },
        k8s: {
          command: 'npx',
          args: ['-y', '@modelcontextprotocol/server-kubernetes'],
          disabled: true,
        },
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.format).toBe('claude');
    expect(result.config.enabled).toBe(true);
    expect(result.config.servers).toHaveLength(2);
    expect(result.config.servers[0]).toEqual({
      name: 'sqlite',
      command: 'uvx',
      args: ['mcp-server-sqlite', '--db-path', '~/test.db'],
      env: { DEBUG: 'true' },
      enabled: true,
    });
    expect(result.config.servers[1]).toEqual({
      name: 'k8s',
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-kubernetes'],
      enabled: false,
    });
  });

  it('converts vscode format with mcp.servers to MCPSettings', () => {
    const raw = {
      mcp: {
        servers: {
          fetch: {
            command: 'docker',
            args: ['run', '-i', '--rm', 'mcp/fetch'],
          },
        },
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.format).toBe('vscode');
    expect(result.config).toEqual({
      enabled: true,
      servers: [
        {
          name: 'fetch',
          command: 'docker',
          args: ['run', '-i', '--rm', 'mcp/fetch'],
          enabled: true,
        },
      ],
    });
  });

  it('converts a raw array of servers to MCPSettings', () => {
    const raw = [
      {
        name: 'direct-server',
        command: 'python',
        args: ['-m', 'server'],
      },
    ];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.format).toBe('servers-array');
    expect(result.config).toEqual({
      enabled: true,
      servers: [
        {
          name: 'direct-server',
          command: 'python',
          args: ['-m', 'server'],
          enabled: true,
        },
      ],
    });
  });

  it('converts a raw dictionary of servers to MCPSettings', () => {
    const raw = {
      servers: {
        local: {
          command: 'node',
          args: ['index.js'],
          enabled: true,
        },
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.format).toBe('servers-map');
    expect(result.config.servers[0].name).toBe('local');
    expect(result.config.servers[0].command).toBe('node');
  });

  it('correctly normalizes server maps containing servers named mcpServers or servers', () => {
    const rawWithMcpServers = {
      mcpServers: {
        command: 'node',
        args: ['index.js'],
      },
      worker: {
        command: 'python',
      },
    };
    const resultMcp = normalizeMcpSettings(rawWithMcpServers);
    expect(resultMcp.valid).toBe(true);
    if (!resultMcp.valid) return;
    expect(resultMcp.format).toBe('servers-map');
    expect(resultMcp.config.servers).toHaveLength(2);
    expect(resultMcp.config.servers.map(s => s.name).sort()).toEqual(['mcpServers', 'worker']);

    const rawWithServers = {
      servers: {
        command: 'node',
        args: ['index.js'],
      },
      worker: {
        command: 'python',
      },
    };
    const resultServers = normalizeMcpSettings(rawWithServers);
    expect(resultServers.valid).toBe(true);
    if (!resultServers.valid) return;
    expect(resultServers.format).toBe('servers-map');
    expect(resultServers.config.servers).toHaveLength(2);
    expect(resultServers.config.servers.map(s => s.name).sort()).toEqual(['servers', 'worker']);
  });

  it('rejects duplicate server names case-insensitively in server array', () => {
    const raw = {
      enabled: true,
      servers: [
        { name: 'sqlite', command: 'cmd1', args: [], enabled: true },
        { name: 'SQLITE', command: 'cmd2', args: [], enabled: true },
      ],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server names must be unique');
  });

  it('rejects missing per-server enabled field in native headlamp format', () => {
    const raw = {
      enabled: true,
      servers: [{ name: 'srv', command: 'docker', args: [] }],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server 1: enabled must be a boolean');
  });

  it('rejects missing args field in native headlamp format', () => {
    const raw = {
      enabled: true,
      servers: [{ name: 'srv', command: 'docker', enabled: true }],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server 1: args must be an array of strings');
    expect(result.errorKey).toBe('Server {{number}}: args must be an array of strings');
    expect(result.errorParams).toEqual({ number: 1 });
  });

  it('defaults missing args to empty array in external/raw-array imports', () => {
    const raw = [{ name: 'srv', command: 'node', enabled: true }];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].args).toEqual([]);
  });

  it('defaults missing enabled field to true in raw-array imports', () => {
    const raw = [{ name: 'srv', command: 'node' }];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].enabled).toBe(true);
  });

  it('rejects duplicate server names case-insensitively in server record', () => {
    const raw = {
      mcpServers: {
        sqlite: { command: 'cmd1' },
        SQLITE: { command: 'cmd2' },
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server names must be unique');
  });

  it('rejects non-object server entries', () => {
    const raw = {
      enabled: true,
      servers: [null],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server 1 must be an object');
  });

  it('rejects server with missing or empty name', () => {
    const raw = {
      enabled: true,
      servers: [{ name: '  ', command: 'docker' }],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server 1: name must be a non-empty string');
  });

  it('rejects server with missing or empty command', () => {
    const raw = {
      enabled: true,
      servers: [{ name: 'srv', command: '' }],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server 1: command must be a non-empty string');
  });

  it('rejects server with invalid args', () => {
    const raw = {
      enabled: true,
      servers: [{ name: 'srv', command: 'docker', args: [123] }],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server 1: args must be an array of strings');
  });

  it('rejects server with invalid env', () => {
    const raw = {
      enabled: true,
      servers: [{ name: 'srv', command: 'docker', args: [], env: { KEY: 123 } }],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('Server 1: env must contain only string key-value pairs');
  });

  it('rejects when servers field is not an array in headlamp format', () => {
    const raw = { enabled: true, servers: {} };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('servers field must be an array');
  });

  it('rejects when servers field is missing in headlamp format', () => {
    const raw = { enabled: true };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe('servers field must be an array');
    expect(result.errorKey).toBe('servers field must be an array');
  });

  it('rejects null or non-object primitives', () => {
    expect(normalizeMcpSettings(null)).toEqual({
      valid: false,
      error: 'enabled field must be a boolean',
      errorKey: 'enabled field must be a boolean',
    });
    expect(normalizeMcpSettings('invalid')).toEqual({
      valid: false,
      error: 'enabled field must be a boolean',
      errorKey: 'enabled field must be a boolean',
    });
  });

  it('honors disabled: true in raw-array imports and maps to enabled: false', () => {
    const raw = [{ name: 's', command: 'node', args: [], disabled: true }];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].enabled).toBe(false);
  });

  it('honors disabled: false in raw-array imports and maps to enabled: true', () => {
    const raw = [{ name: 's', command: 'node', args: [], disabled: false }];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].enabled).toBe(true);
  });

  it('gives precedence to disabled: true over enabled: true in raw-array imports', () => {
    const raw = [{ name: 's', command: 'node', args: [], disabled: true, enabled: true }];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].enabled).toBe(false);
  });

  it('resolves supported VS Code input references from accompanying inputs definitions', () => {
    const raw = {
      mcp: {
        servers: {
          github: {
            command: 'npx',
            args: ['-y', '@modelcontextprotocol/server-github', '--token=${input:gh-token}'],
            env: {
              GITHUB_TOKEN: '${input:gh-token}',
            },
          },
        },
        inputs: [
          {
            id: 'gh-token',
            type: 'promptString',
            default: 'ghp_secretToken123',
          },
        ],
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].env?.GITHUB_TOKEN).toBe('ghp_secretToken123');
    expect(result.config.servers[0].args).toContain('--token=ghp_secretToken123');
  });

  it('rejects unresolved VS Code input reference in env with actionable error', () => {
    const raw = {
      mcp: {
        servers: {
          github: {
            command: 'npx',
            env: {
              API_KEY: '${input:api-key}',
            },
          },
        },
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "github": env "API_KEY" contains unresolved VS Code input reference "${input:api-key}". Please replace it with the actual value.'
    );
  });

  it('rejects unresolved VS Code input reference in args with actionable error', () => {
    const raw = {
      mcp: {
        servers: {
          weather: {
            command: 'node',
            args: ['--api-key=${input:weather-token}'],
          },
        },
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "weather": args contain unresolved VS Code input reference "${input:weather-token}". Please replace it with the actual value.'
    );
  });

  it('rejects unresolved VS Code input reference in raw-array imports', () => {
    const raw = [
      {
        name: 'custom-mcp',
        command: 'node',
        env: {
          SECRET: '${input:my-secret}',
        },
      },
    ];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server 1: env "SECRET" contains unresolved VS Code input reference "${input:my-secret}". Please replace it with the actual value.'
    );
  });

  it('resolves command input references from accompanying inputs definitions', () => {
    const raw = {
      mcp: {
        servers: {
          custom: {
            command: '${input:binPath}',
            args: ['run'],
          },
        },
      },
      inputs: [
        {
          id: 'binPath',
          type: 'promptString',
          default: '/usr/local/bin/my-server',
        },
      ],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].command).toBe('/usr/local/bin/my-server');
  });

  it('rejects unresolved command input reference in server record with actionable error', () => {
    const raw = {
      mcpServers: {
        custom: {
          command: '${input:executable}',
        },
      },
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "custom": command contains unresolved VS Code input reference "${input:executable}". Please replace it with the actual value.'
    );
  });

  it('rejects unresolved command input reference in raw-array imports with actionable error', () => {
    const raw = [
      {
        name: 'custom',
        command: '${input:bin}',
      },
    ];
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server 1: command contains unresolved VS Code input reference "${input:bin}". Please replace it with the actual value.'
    );
  });

  it('preserves shell expressions in native Headlamp configurations without variable substitution', () => {
    const raw = {
      enabled: true,
      servers: [
        {
          name: 'shell-server',
          command: 'sh',
          args: ['-c', 'exec node "${HOME}/mcp.js"'],
          env: { PATH: '${PATH}:/usr/local/bin' },
          enabled: true,
        },
      ],
    };
    const result = normalizeMcpSettings(raw);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.format).toBe('headlamp');
    expect(result.config.servers[0].command).toBe('sh');
    expect(result.config.servers[0].args).toEqual(['-c', 'exec node "${HOME}/mcp.js"']);
    expect(result.config.servers[0].env).toEqual({ PATH: '${PATH}:/usr/local/bin' });
  });

  it('resolves substitutions once and treats replacement values as opaque data', () => {
    const raw = {
      mcp: {
        servers: {
          custom: {
            command: 'node',
            args: ['--token=${env:API_KEY}', '--input=${input:custom-input}'],
            env: {
              KEY: '${env:API_KEY}',
            },
          },
        },
        inputs: [
          {
            id: 'custom-input',
            default: 'literal_${env:NOT_EXPANDED}',
          },
        ],
      },
    };
    const env = {
      API_KEY: 'secret_${literal}_value',
    };
    const result = normalizeMcpSettings(raw, env);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].args).toEqual([
      '--token=secret_${literal}_value',
      '--input=literal_${env:NOT_EXPANDED}',
    ]);
    expect(result.config.servers[0].env?.KEY).toBe('secret_${literal}_value');
  });

  it('handles repeated unterminated ${ prefixes in linear time without backtracking', () => {
    const adversarial = '${'.repeat(50_000);
    const raw = {
      mcp: {
        servers: {
          custom: {
            command: 'node',
            args: [adversarial],
          },
        },
      },
    };
    const start = performance.now();
    const result = normalizeMcpSettings(raw, {});
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(200);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].args[0]).toBe(adversarial);
  });

  it('rejects unsupported cwd and envFile options in VS Code and raw imports', () => {
    const cwdRaw = {
      mcp: {
        servers: {
          'node-srv': {
            command: 'node',
            args: ['server.js'],
            cwd: '/opt/mcp',
          },
        },
      },
    };
    const cwdResult = normalizeMcpSettings(cwdRaw);
    expect(cwdResult.valid).toBe(false);
    if (cwdResult.valid) return;
    expect(cwdResult.error).toBe(
      'Server "node-srv": cwd and envFile are not supported. Resolve working-directory dependencies and environment-file values manually before importing.'
    );

    const envFileRaw = {
      mcp: {
        servers: {
          'env-srv': {
            command: 'node',
            envFile: '.env',
          },
        },
      },
    };
    const envFileResult = normalizeMcpSettings(envFileRaw);
    expect(envFileResult.valid).toBe(false);
    if (envFileResult.valid) return;
    expect(envFileResult.error).toBe(
      'Server "env-srv": cwd and envFile are not supported. Resolve working-directory dependencies and environment-file values manually before importing.'
    );

    const rawArray = [
      {
        name: 'custom-srv',
        command: 'python',
        cwd: '/app',
      },
    ];
    const arrayResult = normalizeMcpSettings(rawArray);
    expect(arrayResult.valid).toBe(false);
    if (arrayResult.valid) return;
    expect(arrayResult.error).toBe(
      'Server 1: cwd and envFile are not supported. Resolve working-directory dependencies and environment-file values manually before importing.'
    );
  });

  it('resolves supported ${env:<name>} references in command, args, and env', () => {
    const raw = {
      mcp: {
        servers: {
          github: {
            command: '${env:NODE_BIN}',
            args: ['server.js', '--token=${env:GITHUB_TOKEN}'],
            env: {
              GITHUB_TOKEN: '${env:GITHUB_TOKEN}',
              API_KEY: 'prefix_${env:API_KEY}',
            },
          },
        },
      },
    };
    const env = {
      NODE_BIN: '/usr/local/bin/node',
      GITHUB_TOKEN: 'ghp_secretToken123',
      API_KEY: 'key_abc',
    };
    const result = normalizeMcpSettings(raw, env);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.config.servers[0].command).toBe('/usr/local/bin/node');
    expect(result.config.servers[0].args).toEqual(['server.js', '--token=ghp_secretToken123']);
    expect(result.config.servers[0].env).toEqual({
      GITHUB_TOKEN: 'ghp_secretToken123',
      API_KEY: 'prefix_key_abc',
    });
  });

  it('rejects unresolved ${env:<name>} reference in env with actionable error', () => {
    const raw = {
      mcp: {
        servers: {
          github: {
            command: 'npx',
            env: {
              GITHUB_TOKEN: '${env:GITHUB_TOKEN}',
            },
          },
        },
      },
    };
    const result = normalizeMcpSettings(raw, {});
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "github": env "GITHUB_TOKEN" contains unresolved environment variable reference "${env:GITHUB_TOKEN}". Please set it in your environment or replace it with the actual value.'
    );
  });

  it('rejects unresolved ${env:<name>} reference in args with actionable error', () => {
    const raw = {
      mcpServers: {
        fetch: {
          command: 'docker',
          args: ['--api-key=${env:REMOTE_KEY}'],
        },
      },
    };
    const result = normalizeMcpSettings(raw, {});
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "fetch": args contain unresolved environment variable reference "${env:REMOTE_KEY}". Please set it in your environment or replace it with the actual value.'
    );
  });

  it('rejects unresolved ${env:<name>} reference in command with actionable error', () => {
    const raw = {
      mcpServers: {
        custom: {
          command: '${env:MY_SERVER_BIN}',
        },
      },
    };
    const result = normalizeMcpSettings(raw, {});
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "custom": command contains unresolved environment variable reference "${env:MY_SERVER_BIN}". Please set it in your environment or replace it with the actual value.'
    );
  });

  it('rejects unresolved ${env:<name>} reference in raw-array imports with actionable error', () => {
    const raw = [
      {
        name: 'custom-mcp',
        command: 'node',
        env: {
          SECRET: '${env:APP_SECRET}',
        },
      },
    ];
    const result = normalizeMcpSettings(raw, {});
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server 1: env "SECRET" contains unresolved environment variable reference "${env:APP_SECRET}". Please set it in your environment or replace it with the actual value.'
    );
  });

  it('rejects inherited object properties such as constructor during env lookup', () => {
    const raw = {
      mcp: {
        servers: {
          test: {
            command: 'node',
            args: ['${env:constructor}'],
          },
        },
      },
    };
    const result = normalizeMcpSettings(raw, {});
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "test": args contain unresolved environment variable reference "${env:constructor}". Please set it in your environment or replace it with the actual value.'
    );
  });

  it('rejects unsupported variable references like ${workspaceFolder} with actionable error', () => {
    const raw = {
      mcp: {
        servers: {
          sqlite: {
            command: 'node',
            args: ['${workspaceFolder}/server.js'],
          },
        },
      },
    };
    const result = normalizeMcpSettings(raw, {});
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.error).toBe(
      'Server "sqlite": args contain unsupported variable reference "${workspaceFolder}". Please replace it with the actual value.'
    );
  });

  it('rejects unsupported variable references in command and env', () => {
    const commandRaw = {
      mcpServers: {
        srv: { command: '${workspaceFolder}/bin/mcp' },
      },
    };
    const commandResult = normalizeMcpSettings(commandRaw, {});
    expect(commandResult.valid).toBe(false);
    if (commandResult.valid) return;
    expect(commandResult.error).toBe(
      'Server "srv": command contains unsupported variable reference "${workspaceFolder}". Please replace it with the actual value.'
    );

    const envRaw = {
      mcpServers: {
        srv: { command: 'node', env: { CONF: '${config:editor.fontSize}' } },
      },
    };
    const envResult = normalizeMcpSettings(envRaw, {});
    expect(envResult.valid).toBe(false);
    if (envResult.valid) return;
    expect(envResult.error).toBe(
      'Server "srv": env "CONF" contains unsupported variable reference "${config:editor.fontSize}". Please replace it with the actual value.'
    );
  });

  it('populates translation catalog keys and parameters on validation errors', () => {
    // 1. Top-level enabled
    const invalidTop = normalizeMcpSettings({ enabled: 'yes', servers: [] });
    expect(invalidTop).toMatchObject({
      valid: false,
      error: 'enabled field must be a boolean',
      errorKey: 'enabled field must be a boolean',
    });

    // 2. Top-level servers
    const invalidServers = normalizeMcpSettings({ enabled: true, servers: 'not-array' });
    expect(invalidServers).toMatchObject({
      valid: false,
      error: 'servers field must be an array',
      errorKey: 'servers field must be an array',
    });

    const missingServers = normalizeMcpSettings({ enabled: true });
    expect(missingServers).toMatchObject({
      valid: false,
      error: 'servers field must be an array',
      errorKey: 'servers field must be an array',
    });

    // 3. Server object
    const nonObjServer = normalizeMcpSettings({ enabled: true, servers: [null] });
    expect(nonObjServer).toMatchObject({
      valid: false,
      error: 'Server 1 must be an object',
      errorKey: 'Server {{number}} must be an object',
      errorParams: { number: 1 },
    });

    // 4. Server name
    const invalidName = normalizeMcpSettings({
      enabled: true,
      servers: [{ name: '', command: 'cmd', enabled: true }],
    });
    expect(invalidName).toMatchObject({
      valid: false,
      error: 'Server 1: name must be a non-empty string',
      errorKey: 'Server {{number}}: name must be a non-empty string',
      errorParams: { number: 1 },
    });

    // 5. Server command
    const invalidCmd = normalizeMcpSettings({
      enabled: true,
      servers: [{ name: 'srv', command: '', enabled: true }],
    });
    expect(invalidCmd).toMatchObject({
      valid: false,
      error: 'Server 1: command must be a non-empty string',
      errorKey: 'Server {{number}}: command must be a non-empty string',
      errorParams: { number: 1 },
    });

    // 6. Duplicate server names
    const duplicateNames = normalizeMcpSettings({
      enabled: true,
      servers: [
        { name: 'srv', command: 'cmd', args: [], enabled: true },
        { name: 'SRV', command: 'cmd', args: [], enabled: true },
      ],
    });
    expect(duplicateNames).toMatchObject({
      valid: false,
      error: 'Server names must be unique',
      errorKey: 'Server names must be unique',
    });

    // 6b. Missing server args in native Headlamp format
    const missingArgs = normalizeMcpSettings({
      enabled: true,
      servers: [{ name: 'srv', command: 'cmd', enabled: true }],
    });
    expect(missingArgs).toMatchObject({
      valid: false,
      error: 'Server 1: args must be an array of strings',
      errorKey: 'Server {{number}}: args must be an array of strings',
      errorParams: { number: 1 },
    });

    // 7. Server args
    const invalidArgs = normalizeMcpSettings({
      enabled: true,
      servers: [{ name: 'srv', command: 'cmd', args: [123], enabled: true }],
    });
    expect(invalidArgs).toMatchObject({
      valid: false,
      error: 'Server 1: args must be an array of strings',
      errorKey: 'Server {{number}}: args must be an array of strings',
      errorParams: { number: 1 },
    });

    // 8. Server env
    const invalidEnv = normalizeMcpSettings({
      enabled: true,
      servers: [{ name: 'srv', command: 'cmd', args: [], env: { KEY: 123 }, enabled: true }],
    });
    expect(invalidEnv).toMatchObject({
      valid: false,
      error: 'Server 1: env must contain only string key-value pairs',
      errorKey: 'Server {{number}}: env must contain only string key-value pairs',
      errorParams: { number: 1 },
    });

    // 9. Server enabled
    const invalidEnabled = normalizeMcpSettings({
      enabled: true,
      servers: [{ name: 'srv', command: 'cmd', args: [], enabled: 'yes' }],
    });
    expect(invalidEnabled).toMatchObject({
      valid: false,
      error: 'Server 1: enabled must be a boolean',
      errorKey: 'Server {{number}}: enabled must be a boolean',
      errorParams: { number: 1 },
    });

    // 10. Server autoApprove
    const invalidAutoApprove = normalizeMcpSettings({
      enabled: true,
      servers: [{ name: 'srv', command: 'cmd', args: [], enabled: true, autoApprove: 'yes' }],
    });
    expect(invalidAutoApprove).toMatchObject({
      valid: false,
      error: 'Server 1: autoApprove must be a boolean',
      errorKey: 'Server {{number}}: autoApprove must be a boolean',
      errorParams: { number: 1 },
    });
  });

  it('rejects sandboxEnabled: true in VS Code and raw array imports until restrictions are preserved', () => {
    const vscodeRaw = {
      mcp: {
        servers: {
          'sandboxed-srv': {
            command: 'npx',
            args: ['-y', '@example/mcp-server'],
            sandboxEnabled: true,
          },
        },
      },
    };
    const vscodeResult = normalizeMcpSettings(vscodeRaw);
    expect(vscodeResult.valid).toBe(false);
    if (vscodeResult.valid) return;
    expect(vscodeResult.error).toBe(
      'Server "sandboxed-srv": sandboxEnabled is not supported. Headlamp cannot preserve sandbox filesystem and network restrictions when launching stdio servers.'
    );

    const arrayRaw = [
      {
        name: 'sandboxed-array-srv',
        command: 'node',
        args: ['server.js'],
        sandboxEnabled: true,
      },
    ];
    const arrayResult = normalizeMcpSettings(arrayRaw);
    expect(arrayResult.valid).toBe(false);
    if (arrayResult.valid) return;
    expect(arrayResult.error).toBe(
      'Server 1: sandboxEnabled is not supported. Headlamp cannot preserve sandbox filesystem and network restrictions when launching stdio servers.'
    );

    const disabledSandboxRaw = {
      mcp: {
        servers: {
          'unrestricted-srv': {
            command: 'node',
            args: ['server.js'],
            sandboxEnabled: false,
          },
        },
      },
    };
    const disabledSandboxResult = normalizeMcpSettings(disabledSandboxRaw);
    expect(disabledSandboxResult.valid).toBe(true);
  });
});

describe('convertExternalMcpConfig', () => {
  it('returns MCPSettings for valid external config', () => {
    const claude = {
      mcpServers: {
        git: { command: 'uvx', args: ['mcp-server-git'] },
      },
    };
    const converted = convertExternalMcpConfig(claude);
    expect(converted).not.toBeNull();
    expect(converted?.enabled).toBe(true);
    expect(converted?.servers[0].name).toBe('git');
    expect(converted?.servers[0].command).toBe('uvx');
  });

  it('returns null for invalid config', () => {
    expect(convertExternalMcpConfig(null)).toBeNull();
    expect(convertExternalMcpConfig({ mcpServers: { git: { command: '' } } })).toBeNull();
  });
});

describe('getKnownMcpConfigFilePaths', () => {
  it('returns Windows paths when platform is win32', () => {
    const env = { APPDATA: 'C:\\Users\\test\\AppData\\Roaming', USERPROFILE: 'C:\\Users\\test' };
    const paths = getKnownMcpConfigFilePaths('win32', env);
    expect(paths.some(p => p.source === 'claude' && p.path.includes('AppData\\Roaming\\Claude'))).toBe(
      true
    );
    expect(paths.some(p => p.source === 'cursor' && p.path.includes('.cursor\\mcp.json'))).toBe(true);
    expect(paths.some(p => p.source === 'vscode' && p.path.includes('AppData\\Roaming\\Code\\User\\mcp.json'))).toBe(
      true
    );
  });

  it('returns macOS paths when platform is darwin', () => {
    const env = { HOME: '/Users/test' };
    const paths = getKnownMcpConfigFilePaths('darwin', env);
    expect(
      paths.some(
        p => p.source === 'claude' && p.path.includes('/Library/Application Support/Claude')
      )
    ).toBe(true);
    expect(paths.some(p => p.source === 'cursor' && p.path.includes('/.cursor/mcp.json'))).toBe(true);
    expect(
      paths.some(
        p => p.source === 'vscode' && p.path.includes('/Library/Application Support/Code/User/mcp.json')
      )
    ).toBe(true);
  });

  it('returns Linux paths when platform is linux', () => {
    const env = { HOME: '/home/test' };
    const paths = getKnownMcpConfigFilePaths('linux', env);
    expect(
      paths.some(p => p.source === 'claude' && p.path.includes('/home/test/.config/Claude'))
    ).toBe(true);
    expect(paths.some(p => p.source === 'cursor' && p.path.includes('/.cursor/mcp.json'))).toBe(true);
    expect(
      paths.some(p => p.source === 'vscode' && p.path.includes('/home/test/.config/Code/User/mcp.json'))
    ).toBe(true);
  });

  it('honors XDG_CONFIG_HOME on Linux for Claude and VS Code', () => {
    const env = { HOME: '/home/test', XDG_CONFIG_HOME: '/custom/config' };
    const paths = getKnownMcpConfigFilePaths('linux', env);
    expect(
      paths.some(p => p.source === 'claude' && p.path.includes('/custom/config/Claude'))
    ).toBe(true);
    expect(
      paths.some(p => p.source === 'vscode' && p.path.includes('/custom/config/Code/User/mcp.json'))
    ).toBe(true);
  });
});
