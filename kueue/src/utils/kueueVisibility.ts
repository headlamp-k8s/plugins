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

/** Kueue's on-demand visibility API, served as v1beta2 since Kueue 0.15. */
const visibilityApiVersion = 'visibility.kueue.x-k8s.io/v1beta2';

/** Kueue's own default page size for pendingworkloads. */
const pageSize = 1000;

/** How often to reread a pendingworkloads list, since it cannot be watched. */
export const pendingWorkloadsRefreshMs = 15000;

/**
 * Read a pendingworkloads list from Kueue's visibility API, following offset pages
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
  // Leaving cluster out, rather than undefined, keeps the current cluster.
  const params = cluster ? { cluster } : {};

  try {
    const items: PendingWorkloadSummaryItem[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const summary = await request(
        `/apis/${visibilityApiVersion}/${path}?limit=${pageSize}&offset=${offset}`,
        params,
        false
      );
      const page = summary?.items || [];
      items.push(...page);
      if (page.length < pageSize) {
        return items;
      }
    }
  } catch {
    // Clusters without the visibility API return 404, and users without access get 403.
  }

  return null;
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
      fetchPendingWorkloads(path, cluster).then(result => {
        if (created.stopped) {
          return;
        }
        created.loaded = true;
        created.items = result;
        created.listeners.forEach(notify => notify(result));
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
  const [result, setResult] = useState<{
    path: string;
    cluster?: string;
    items: PendingWorkloads;
  }>();

  useEffect(() => {
    if (!path) {
      setResult(undefined);
      return;
    }
    return subscribePendingWorkloads(path, cluster, items => setResult({ path, cluster, items }));
  }, [path, cluster]);

  // Effects run after render. Never show a previous queue's items during that first render.
  return result && result.path === path && result.cluster === cluster ? result.items : null;
}
