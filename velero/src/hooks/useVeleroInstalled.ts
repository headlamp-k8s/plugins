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

import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import { useCluster } from '@kinvolk/headlamp-plugin/lib/k8s';
import { useEffect, useState } from 'react';

/** True when the API group probe failed because Velero is not registered (HTTP 404). */
function isVeleroApiNotFound(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as { status?: number }).status === 404
  );
}

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

/**
 * Probes whether Velero is installed by calling GET /apis/velero.io/v1.
 * Returns null for installed while the check is in flight.
 *
 * Only a 404 is treated as "not installed". Other failures (403, 500, network)
 * are retained as `error` so callers can show an access/load failure instead of
 * a false "Velero not detected" empty state.
 */
export function useVeleroInstalled(clusterOverride?: string): {
  installed: boolean | null;
  loading: boolean;
  error: Error | null;
} {
  const urlCluster = useCluster();
  const cluster = clusterOverride || urlCluster;
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!cluster) {
      setInstalled(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setInstalled(null);
    setError(null);

    async function probe() {
      try {
        await ApiProxy.request('/apis/velero.io/v1', { method: 'GET', cluster });
        if (!cancelled) {
          setInstalled(true);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          if (isVeleroApiNotFound(err)) {
            setInstalled(false);
            setError(null);
          } else {
            // Not a confirmed missing install — keep installed unset and surface the error.
            setInstalled(null);
            setError(toError(err));
          }
        }
      }
    }

    void probe();

    return () => {
      cancelled = true;
    };
  }, [cluster]);

  return {
    installed,
    loading: installed === null && error === null,
    error,
  };
}
