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

import { StatusLabel } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { GraphNode } from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import { Box } from '@mui/system';
import { AdmissionCheck } from '../resources/admissionCheck';
import { ClusterQueue } from '../resources/clusterQueue';
import { LocalQueue } from '../resources/localQueue';
import { Workload } from '../resources/workload';

/** Short facts shown when hovering a Kueue node on the Map. */
export function getKueueGlanceLabels(object: unknown): string[] | null {
  if (object instanceof Workload) {
    const labels = [`Status: ${object.statusDisplay}`];
    if (object.blockerStageDisplay !== '-') {
      labels.push(`Blocked on: ${object.blockerStageDisplay}`);
    }
    labels.push(`Queue: ${object.queueNameDisplay}`);
    return labels;
  }

  if (object instanceof LocalQueue || object instanceof ClusterQueue) {
    return [
      `Status: ${object.statusDisplay}`,
      `Pending: ${object.pendingWorkloads}`,
      `Admitted: ${object.admittedWorkloads}`,
    ];
  }

  if (object instanceof AdmissionCheck) {
    return [
      `Status: ${object.statusDisplay || 'Unknown'}`,
      `Controller: ${object.controllerName || '-'}`,
    ];
  }

  return null;
}

/** Glance for Workload, LocalQueue, ClusterQueue and AdmissionCheck nodes. Other nodes get nothing. */
export function KueueGlance({ node }: { node: GraphNode }) {
  const labels = getKueueGlanceLabels(node.kubeObject);

  if (!labels) {
    return null;
  }

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap">
      {labels.map(label => (
        <StatusLabel key={label} status="">
          {label}
        </StatusLabel>
      ))}
    </Box>
  );
}
