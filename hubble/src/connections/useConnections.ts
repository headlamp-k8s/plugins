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

import { useEffect, useState } from 'react';
import type { AdapterService } from '../utils/settings';
import { type FlowPeer, getFlowSnapshot } from './flows';
import { type Connection, stitchConnections } from './stitch';

/** How often the snapshot is asked for again while the page is open. */
export const CONNECTIONS_REFRESH_MS = 10000;

/** Why the flows couldn't be loaded. */
export interface ConnectionsError {
  /** The HTTP status, when there was an answer. */
  status?: number;
  message: string;
}

/** What the views need: the connections, or why they couldn't be loaded. */
export interface ConnectionsState {
  /** Null until the first snapshot arrives. */
  connections: Connection[] | null;
  lostEvents: number;
  /** Nodes Hubble Relay couldn't read, so their flows are missing. */
  unreadNodes: string[];
  error: ConnectionsError | null;
}

const EMPTY: ConnectionsState = { connections: null, lostEvents: 0, unreadNodes: [], error: null };

export interface PodScope {
  namespace: string;
  pod: string;
  createdAt?: string;
  podIPs?: { ip: string }[];
}

/**
 * Loads a pod's recent flows from the adapter, stitches them into connections, and does
 * it again every few seconds while the tab is shown, and right away when it's shown
 * again. A refresh that is still running is not started twice.
 * When a refresh fails, the last connections stay and the error is set.
 *
 * @param cluster - The cluster to ask.
 * @param service - Where the adapter's Service is.
 * @param scope - The current pod's name, namespace and lifetime.
 */
export function useConnections(
  cluster: string,
  service: AdapterService,
  scope: PodScope
): ConnectionsState {
  const { namespace, pod, createdAt, podIPs } = scope;
  // Kubernetes assigns at most one address per family. Depend on the addresses so
  // receiving a new Pod object with the same status does not restart polling.
  const primaryIP = podIPs?.[0]?.ip;
  const secondaryIP = podIPs?.[1]?.ip;
  const [state, setState] = useState<ConnectionsState>(EMPTY);

  useEffect(() => {
    const created = createdAt ? Date.parse(createdAt) : undefined;
    const isCurrentPod = (peer: FlowPeer) =>
      peer.pod === pod &&
      peer.namespace === namespace &&
      (!primaryIP || peer.ip === primaryIP || peer.ip === secondaryIP);
    let cancelled = false;
    let inFlight = false;
    setState(EMPTY);

    async function load() {
      // A pod's flows can be a megabyte, so a tab in the background doesn't ask for them.
      // The next refresh after the tab is shown again catches up.
      if (inFlight || document.hidden) {
        return;
      }
      inFlight = true;
      try {
        const { flows, lostEvents, unreadNodes } = await getFlowSnapshot(cluster, service, {
          namespace,
          pod,
        });
        if (!cancelled) {
          // Relay identifies pods by namespace/name. Discard the previous pod's records
          // before stitching, including when Kubernetes reused its IP and ports.
          const current = flows.filter(
            flow =>
              (created === undefined || Date.parse(flow.time) >= created) &&
              (isCurrentPod(flow.source) || isCurrentPod(flow.destination))
          );
          setState({
            connections: stitchConnections(current),
            lostEvents,
            unreadNodes,
            error: null,
          });
        }
      } catch (err) {
        if (!cancelled) {
          const { status, message } = err as { status?: number; message?: string };
          setState(previous => ({
            ...previous,
            error: { status, message: message ?? String(err) },
          }));
        }
      } finally {
        inFlight = false;
      }
    }

    load();
    const timer = setInterval(load, CONNECTIONS_REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [cluster, service, namespace, pod, createdAt, primaryIP, secondaryIP]);

  return state;
}
