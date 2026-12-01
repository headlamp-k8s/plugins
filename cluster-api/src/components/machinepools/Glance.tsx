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
import { GraphNode } from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import { Box } from '@mui/system';
import { getCondition } from '../../resources/common';
import {
  ClusterApiMachinePool,
  getMachinePoolConditions,
  getMachinePoolUpToDateReplicas,
  MachinePool,
} from '../../resources/machinepool';
import { getPhaseStatus } from '../common/util';

/**
 * Renders a brief "glance" summary for a MachinePool on the map.
 * Displays replica counts, phase, cluster name, and readiness.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function MachinePoolGlance({ node }: { node: GraphNode }) {
  if (node.kubeObject?.kind !== MachinePool.kind) {
    // Return null if the node cannot be rendered by this glance
    return null;
  }

  const mp = node.kubeObject as MachinePool;
  const data = mp.jsonData as ClusterApiMachinePool;
  const spec = data?.spec;
  const status = data?.status;

  const desired = spec?.replicas ?? 1;
  const ready = status?.readyReplicas ?? 0;
  const available = status?.availableReplicas ?? undefined;
  const upToDate = getMachinePoolUpToDateReplicas(data) ?? undefined;
  const phase: string | undefined = status?.phase;
  const clusterName: string | undefined = spec?.clusterName;
  const provider = spec?.template?.spec?.infrastructureRef?.kind || 'Unknown';

  const conditions = getMachinePoolConditions(data);
  const readyCondition = getCondition(conditions, 'Available') ?? getCondition(conditions, 'Ready');
  const isReady = readyCondition?.status === 'True';

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="mp-glance">
      {clusterName && <StatusLabel status="">{`Cluster: ${clusterName}`}</StatusLabel>}
      {phase && <StatusLabel status={getPhaseStatus(phase)}>{`${phase}`}</StatusLabel>}
      <StatusLabel status="">{`Provider: ${provider}`}</StatusLabel>
      <StatusLabel status={phase ? getPhaseStatus(phase) : ''}>
        {`Replicas: ${ready}/${desired}`}
      </StatusLabel>
      {available !== undefined && (
        <StatusLabel status={available >= desired ? 'success' : 'warning'}>
          {`Available: ${available}`}
        </StatusLabel>
      )}
      {upToDate !== undefined && (
        <StatusLabel status={upToDate >= desired ? 'success' : 'warning'}>
          {`Up-to-date: ${upToDate}`}
        </StatusLabel>
      )}

      {readyCondition && (
        <StatusLabel status={isReady ? 'success' : 'error'}>
          {isReady ? 'Ready' : 'Not Ready'}
        </StatusLabel>
      )}
    </Box>
  );
}
