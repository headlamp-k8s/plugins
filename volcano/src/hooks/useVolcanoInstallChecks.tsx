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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { useEffect, useState } from 'react';
import {
  InstallProbeResult,
  probeVolcanoCoreInstalled,
  probeVolcanoFlowInstalled,
} from '../volcanoInstallChecks';

/**
 * Runs an install probe for the current cluster.
 *
 * Re-probes when the cluster changes, and ignores a probe that settles after
 * unmount so it cannot write state into a component that has gone away.
 *
 * @param probe - Probe to run for the current cluster.
 * @returns notInstalled (discovery returned 404) and isLoading (probe in flight).
 *   There is deliberately no positive flag. When the probe cannot complete both
 *   are false, so callers render their content and let the real request report the
 *   failure. Gating on an isInstalled flag instead would send that case back to the
 *   banner, which is the behaviour this check exists to avoid.
 */
function useInstallProbe(probe: () => Promise<InstallProbeResult>) {
  const cluster = K8s.useCluster();
  const [result, setResult] = useState<InstallProbeResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);

    probe().then(probed => {
      if (!cancelled) {
        setResult(probed);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [cluster, probe]);

  return {
    notInstalled: result === 'absent',
    isLoading: result === null,
  };
}

/** Tracks whether Volcano's scheduling and job API groups are served. */
export function useVolcanoCoreInstalled() {
  return useInstallProbe(probeVolcanoCoreInstalled);
}

/** Tracks whether Volcano's JobFlow/JobTemplate API group is served. */
export function useVolcanoFlowInstalled() {
  return useInstallProbe(probeVolcanoFlowInstalled);
}
