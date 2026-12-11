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

import { expandEnvAndResolvePaths } from '@headlamp-k8s/ai-common/mcp/config/serverConfig';
import type { MCPServer, MCPSettings } from '@headlamp-k8s/ai-common/mcp/types';
import { MultiServerMCPClient } from '@langchain/mcp-adapters';
import { execFileSync } from 'child_process';

/** Minimal shape of a tool the assistant session can run. */
export interface MCPTool {
  name: string;
  invoke(input: unknown): Promise<unknown> | unknown;
}

/** Tools loaded from the configured MCP servers, plus a function that stops them. */
export interface LoadedMCPTools {
  /** Tools named `<server>__<tool>`. Empty when MCP is disabled or no server started. */
  tools: MCPTool[];
  /** Names of the servers that were started. */
  serverNames: string[];
  /** Stops all MCP server processes. Safe to call more than once. */
  cleanup: () => Promise<void>;
}

/** Minimal MCP client surface used by the loader, injectable for tests. */
export interface MCPClientLike {
  getTools(): Promise<MCPTool[]>;
  close(): Promise<void>;
}

/** Options for {@link loadMCPTools}. */
export interface LoadMCPToolsOptions {
  /** Receives a message for each server or load failure. */
  onWarning?: (message: string) => void;
  /** Creates the MCP client. Defaults to a `MultiServerMCPClient`. */
  createClient?: (
    mcpServers: Record<string, MCPServerConnection>,
    onConnectionError: (args: { serverName: string; error?: unknown }) => void
  ) => MCPClientLike;
}

/** Stdio connection settings passed to the MCP client for one server. */
export interface MCPServerConnection {
  transport: 'stdio';
  command: string;
  args: string[];
  env: Record<string, string>;
  restart: { enabled: boolean; maxAttempts: number; delayMs: number };
}

/** Returns the kubectl context used by the CLI, if one is available. */
function getCurrentCluster(): string | null {
  try {
    const context = execFileSync('kubectl', ['config', 'current-context'], {
      encoding: 'utf-8',
      timeout: 15_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    return context || null;
  } catch {
    return null;
  }
}

/**
 * Returns the servers that should be started: MCP must be enabled globally and
 * the server must be enabled and have a non-ambiguous, unique name and a command.
 *
 * Server names containing `__` are rejected because tool names use `<server>__<tool>`
 * and the approval manager matches on that prefix.
 */
export function getEnabledMCPServers(settings: MCPSettings | undefined): MCPServer[] {
  if (!settings?.enabled || !Array.isArray(settings.servers)) return [];
  const seen = new Set<string>();
  return settings.servers.filter(server => {
    if (!server.enabled || !server.name || !server.command) return false;
    if (server.name.includes('__') || seen.has(server.name)) return false;
    seen.add(server.name);
    return true;
  });
}

/** Names of the enabled servers that run their tools without prompting. */
export function getAutoApprovedMCPServers(settings: MCPSettings | undefined): string[] {
  return getEnabledMCPServers(settings)
    .filter(server => server.autoApprove)
    .map(server => server.name);
}

/** Builds the stdio connection settings for each server, inheriting the CLI's environment. */
export function buildMCPServerConnections(
  servers: MCPServer[],
  currentCluster: string | null = getCurrentCluster()
): Record<string, MCPServerConnection> {
  const connections: Record<string, MCPServerConnection> = {};
  for (const server of servers) {
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries({ ...process.env, ...server.env })) {
      if (typeof value === 'string') env[key] = value;
    }
    connections[server.name] = {
      transport: 'stdio',
      command: server.command,
      args: expandEnvAndResolvePaths(server.args || [], currentCluster),
      env,
      restart: { enabled: true, maxAttempts: 3, delayMs: 2000 },
    };
  }
  return connections;
}

const noTools = (): LoadedMCPTools => ({
  tools: [],
  serverNames: [],
  cleanup: async () => {},
});

/**
 * Starts the enabled MCP servers and loads their tools.
 *
 * A server that fails to start is reported through `onWarning` and skipped, so
 * the other servers and the built-in tools still work.
 */
export async function loadMCPTools(
  settings: MCPSettings | undefined,
  options: LoadMCPToolsOptions = {}
): Promise<LoadedMCPTools> {
  const warn = options.onWarning ?? (() => {});
  if (settings?.enabled && Array.isArray(settings.servers)) {
    for (const server of settings.servers) {
      if (server.enabled && server.name && server.command && server.name.includes('__')) {
        warn(`Skipping MCP server "${server.name}": server names must not contain "__".`);
      }
    }
  }
  const servers = getEnabledMCPServers(settings);
  if (servers.length === 0) return noTools();
  const connections = buildMCPServerConnections(servers);
  const onConnectionError = ({ serverName, error }: { serverName: string; error?: unknown }) => {
    const reason = error instanceof Error ? error.message : String(error ?? 'unknown error');
    warn(`MCP server "${serverName}" failed to start: ${reason}`);
  };
  const createClient =
    options.createClient ??
    ((mcpServers, onError) =>
      new MultiServerMCPClient({
        mcpServers,
        // Prefix tool names with the server name, which also keeps tools from
        // different servers apart and matches the per-server auto-approve rule.
        prefixToolNameWithServerName: true,
        throwOnLoadError: false,
        onConnectionError: onError,
      }) as unknown as MCPClientLike);

  const client = createClient(connections, onConnectionError);
  let closed = false;
  const cleanup = async () => {
    if (closed) return;
    closed = true;
    try {
      await client.close();
    } catch {
      /* ignore */
    }
  };

  let tools: MCPTool[];
  try {
    tools = (await client.getTools()) ?? [];
  } catch (error) {
    warn(`Could not load MCP tools: ${error instanceof Error ? error.message : String(error)}`);
    await cleanup();
    return noTools();
  }

  if (tools.length === 0) {
    await cleanup();
    return noTools();
  }

  const serverNames = Object.keys(connections).filter(name =>
    tools.some(tool => tool.name.startsWith(`${name}__`))
  );
  return { tools, serverNames, cleanup };
}
