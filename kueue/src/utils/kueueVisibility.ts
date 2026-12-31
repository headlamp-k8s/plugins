/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { request } from '@kinvolk/headlamp-plugin/lib/ApiProxy';
import { useEffect, useState } from 'react';
import type { PendingWorkloadSummaryItem } from '../resources/workloadFormatters';

/** Kueue's on-demand visibility API group. */
export const visibilityApiGroup = 'visibility.kueue.x-k8s.io';

/** Visibility API versions tried in order: v1beta2 (Kueue 0.15+), then v1beta1. */
export const visibilityApiVersions = [
  `${visibilityApiGroup}/v1beta2`,
  `${visibilityApiGroup}/v1beta1`,
];

/** Kueue's own default page size for pendingworkloads. */
const pageSize = 1000;

/** How often to reread a pendingworkloads list, since it cannot be watched. */
export const pendingWorkloadsRefreshMs = 15000;

/** Working visibility API version discovered per cluster (empty string for default cluster). */
const resolvedVersions = new Map<string, string>();

/** Clear cached visibility API versions. Intended for tests. */
export function resetVisibilityVersionCache() {
  resolvedVersions.clear();
}

function getErrorStatus(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | undefined)?.status;
  return typeof status === 'number' ? status : undefined;
}

async function fetchPendingWorkloadsForVersion(
  apiVersion: string,
  path: string,
  cluster?: string
): Promise<PendingWorkloadSummaryItem[]> {
  // Leaving cluster out, rather than undefined, keeps the current cluster.
  const params = cluster ? { cluster } : {};
  const items: PendingWorkloadSummaryItem[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const summary = await request(
      `/apis/${apiVersion}/${path}?limit=${pageSize}&offset=${offset}`,
      params,
      false
    );
    const page = summary?.items || [];
    items.push(...page);
    if (page.length < pageSize) {
      return items;
    }
  }
}

interface PendingWorkloadsResult {
  items: PendingWorkloadSummaryItem[] | null;
  permanent: boolean;
}

async function loadPendingWorkloads(
  path: string,
  cluster?: string
): Promise<PendingWorkloadsResult> {
  const clusterKey = cluster ?? '';
  const cachedVersion = resolvedVersions.get(clusterKey);
  const versionsToTry = cachedVersion ? [cachedVersion] : visibilityApiVersions;

  for (let i = 0; i < versionsToTry.length; i++) {
    const apiVersion = versionsToTry[i];
    try {
      const items = await fetchPendingWorkloadsForVersion(apiVersion, path, cluster);
      resolvedVersions.set(clusterKey, apiVersion);
      return { items, permanent: false };
    } catch (error) {
      const status = getErrorStatus(error);
      // 403 means access is denied, not a missing API version. Do not cache it
      // globally since RBAC may differ by namespace or queue.
      if (status === 403) {
        return { items: null, permanent: true };
      }
      if (status === 404) {
        if (!cachedVersion && i < versionsToTry.length - 1) {
          continue;
        }
        return { items: null, permanent: true };
      }
      // Transient errors (5xx, network failures) leave polling active.
      return { items: null, permanent: false };
    }
  }

  return { items: null, permanent: true };
}

/**
 * Read a pendingworkloads list from Kueue's visibility API, trying v1beta2 then
 * v1beta1 and caching the working version per cluster. Follows offset pages
 * until a short page shows the list is complete.
 * Returns null when the API is not served or access is denied.
 *
 * @param path - Resource path under the API version, such as `clusterqueues/<name>/pendingworkloads`.
 * @param cluster - Cluster to ask, when it is not the current one.
 */
export async function fetchPendingWorkloads(
  path: string,
  cluster?: string
): Promise<PendingWorkloadSummaryItem[] | null> {
  const { items } = await loadPendingWorkloads(path, cluster);
  return items;
}

type PendingWorkloads = PendingWorkloadSummaryItem[] | null;

/** One running poll of a pendingworkloads list, shared by every component showing it. */
interface SharedPoll {
  loaded: boolean;
  items: PendingWorkloads;
  listeners: Set<(items: PendingWorkloads) => void>;
  timer?: ReturnType<typeof setTimeout>;
  stopped: boolean;
}

const polls = new Map<string, SharedPoll>();

/**
 * Follow a pendingworkloads list, joining the poll already running for the same cluster
 * and path so several panels on one page (one per LeaderWorkerSet group, say) send one
 * request every pendingWorkloadsRefreshMs between them. Returns the unsubscribe function.
 */
function subscribePendingWorkloads(
  path: string,
  cluster: string | undefined,
  listener: (items: PendingWorkloads) => void
) {
  const key = `${cluster ?? ''}|${path}`;
  let poll = polls.get(key);
  if (!poll) {
    const created: SharedPoll = {
      loaded: false,
      items: null,
      listeners: new Set(),
      stopped: false,
    };
    const load = () =>
      loadPendingWorkloads(path, cluster).then(({ items, permanent }) => {
        if (created.stopped) {
          return;
        }
        created.loaded = true;
        created.items = items;
        created.listeners.forEach(notify => notify(items));
        // Stop polling on permanent 404/403 responses so unavailable or forbidden
        // endpoints are not retried forever.
        if (permanent) {
          created.stopped = true;
          return;
        }
        // Wait for this lookup before starting the next, so slow ones cannot overlap.
        created.timer = setTimeout(load, pendingWorkloadsRefreshMs);
      });
    polls.set(key, created);
    poll = created;
    load();
  } else if (poll.loaded) {
    listener(poll.items);
  }

  const joined = poll;
  joined.listeners.add(listener);
  return () => {
    joined.listeners.delete(listener);
    if (joined.listeners.size === 0) {
      joined.stopped = true;
      clearTimeout(joined.timer);
      polls.delete(key);
    }
  };
}

/**
 * Keep a pendingworkloads list loaded, rereading it every pendingWorkloadsRefreshMs so
 * it follows Workloads being admitted, added or deleted. Pass a null path to skip it.
 * Returns null until loaded, and when the API is not served or access is denied.
 */
export function usePendingWorkloads(path: string | null, cluster?: string) {
  const [items, setItems] = useState<PendingWorkloads>(null);

  useEffect(() => {
    setItems(null);
    if (!path) {
      return;
    }
    return subscribePendingWorkloads(path, cluster, setItems);
  }, [path, cluster]);

  return items;
}
