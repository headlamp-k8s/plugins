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

import {
  type ClientConfig,
  type Connection,
  MultiServerMCPClient,
  type StdioConnection,
} from '@langchain/mcp-adapters';

type AdapterInternals = {
  _attemptReconnect(
    serverName: string,
    connection: Connection,
    maxAttempts?: number,
    delayMs?: number
  ): Promise<void>;
  _initializeStdioConnection(serverName: string, connection: StdioConnection): Promise<void>;
  close(): Promise<void>;
};

type ReconnectState = {
  delayMs: number;
  connected: boolean;
};

function isStdioConnection(connection: Connection): connection is StdioConnection {
  return 'command' in connection;
}

function waitForRestart(delayMs: number, signal: AbortSignal): Promise<void> {
  if (delayMs <= 0 || signal.aborted) return Promise.resolve();

  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, delayMs);
    signal.addEventListener('abort', finish, { once: true });
  });
}

// Adapter 1.x restart handlers treat intentional shutdown as a crash.
export function createMultiServerMCPClient(config: ClientConfig): MultiServerMCPClient {
  const client = new MultiServerMCPClient(config);
  const internals = client as unknown as AdapterInternals;
  if (
    typeof internals._attemptReconnect !== 'function' ||
    typeof internals._initializeStdioConnection !== 'function'
  ) {
    return client;
  }

  const shutdown = new AbortController();
  const reconnectStates = new Map<string, ReconnectState>();
  const pendingReconnects = new Set<Promise<void>>();
  const initializeStdioConnection = internals._initializeStdioConnection.bind(client);
  const attemptReconnect = internals._attemptReconnect.bind(client);
  const close = internals.close.bind(client);

  const trackReconnect = (reconnect: Promise<void>): Promise<void> => {
    pendingReconnects.add(reconnect);
    void reconnect.then(
      () => pendingReconnects.delete(reconnect),
      () => pendingReconnects.delete(reconnect)
    );
    return reconnect;
  };

  internals._initializeStdioConnection = async (serverName, connection) => {
    if (shutdown.signal.aborted) return;

    const state = reconnectStates.get(serverName);
    if (state) {
      await waitForRestart(state.delayMs, shutdown.signal);
      if (shutdown.signal.aborted) return;
    }

    await initializeStdioConnection(serverName, connection);
    if (state && reconnectStates.get(serverName) === state) {
      state.connected = true;
    }
  };

  internals._attemptReconnect = (serverName, connection, maxAttempts = 3, delayMs = 1000) => {
    if (shutdown.signal.aborted) return Promise.resolve();
    if (!isStdioConnection(connection)) {
      return trackReconnect(attemptReconnect(serverName, connection, maxAttempts, delayMs));
    }

    return trackReconnect(
      (async () => {
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          if (shutdown.signal.aborted) return;

          const state: ReconnectState = { delayMs, connected: false };
          reconnectStates.set(serverName, state);
          try {
            await attemptReconnect(serverName, connection, 1, 0);
          } finally {
            if (reconnectStates.get(serverName) === state) {
              reconnectStates.delete(serverName);
            }
          }
          if (state.connected) return;
        }
      })()
    );
  };

  let closePromise: Promise<void> | null = null;
  internals.close = () => {
    if (!closePromise) {
      shutdown.abort();
      closePromise = (async () => {
        try {
          await Promise.allSettled([...pendingReconnects]);
          await close();
        } finally {
          await Promise.allSettled([...pendingReconnects]);
        }
      })();
    }
    return closePromise;
  };

  return client;
}
