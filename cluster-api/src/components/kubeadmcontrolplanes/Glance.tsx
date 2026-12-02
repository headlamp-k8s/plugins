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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { StatusLabel } from '@kinvolk/headlamp-plugin/lib/components/common';
import { GraphNode } from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import { Box } from '@mui/system';
import { getCondition } from '../../resources/common';
import { getKCPConditions, KubeadmControlPlane } from '../../resources/kubeadmcontrolplane';
import { getPhaseStatus } from '../common/util';

/**
 * Renders a brief "glance" summary for a KubeadmControlPlane on the map.
 * Displays replicas, version, readiness, strategy, and provider.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function KubeadmControlPlaneGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation();
  if (node.kubeObject?.kind !== KubeadmControlPlane.kind) {
    return null;
  }

  const kcp = node.kubeObject as KubeadmControlPlane;
  const data = kcp.jsonData;
  const spec = data?.spec ?? {};
  const status = data?.status ?? {};

  const desired = spec.replicas ?? 1;
  const ready = status.readyReplicas ?? 0;
  // Try v1beta2 nested or direct
  const available = status.v1beta2?.availableReplicas ?? status.availableReplicas ?? undefined;
  const upToDate =
    status.v1beta2?.upToDateReplicas ??
    status.updatedReplicas ??
    status.upToDateReplicas ??
    undefined;

  const version = spec.version ?? null;
  const initialized: boolean | undefined =
    status.initialized ?? status.initialization?.controlPlaneInitialized;
  const paused = spec.paused === true;
  const observedGeneration = status.observedGeneration;
  const strategy = spec.rolloutStrategy?.type ?? spec.strategy?.type ?? 'RollingUpdate';
  const clustername = data.metadata?.labels?.['cluster.x-k8s.io/cluster-name'];

  // Extract provider from machineTemplate infrastructureRef
  const infraRef =
    spec.machineTemplate?.infrastructureRef ||
    (spec.machineTemplate?.spec as any)?.infrastructureRef;
  const provider = infraRef?.kind;

  const conditions = getKCPConditions(data);
  const readyCondition = getCondition(conditions, 'Available') ?? getCondition(conditions, 'Ready');
  const isReady = readyCondition?.status === 'True';

  // Derive a phase-like label from replica state
  const phaseLabel =
    ready === desired && ready > 0 ? 'Running' : ready < desired ? 'Provisioning' : 'Unknown';

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="kcp-glance">
      {clustername && (
        <StatusLabel status="">
          {t('Cluster: {{clusterName}}', { clusterName: clustername })}
        </StatusLabel>
      )}
      {version && <StatusLabel status="">{`${version}`}</StatusLabel>}

      {provider && <StatusLabel status="">{t('Provider: {{provider}}', { provider })}</StatusLabel>}
      <StatusLabel status="">{t('Strategy: {{strategy}}', { strategy })}</StatusLabel>
      {observedGeneration !== undefined && (
        <StatusLabel status="">
          {t('Gen: {{generation}}', { generation: observedGeneration })}
        </StatusLabel>
      )}
      {initialized !== undefined && (
        <StatusLabel status={initialized ? 'success' : 'warning'}>
          {initialized ? t('Initialized') : t('Not Initialized')}
        </StatusLabel>
      )}
      <StatusLabel status={getPhaseStatus(phaseLabel)}>
        {t('Replicas: {{ready}}/{{desired}}', { ready, desired })}
      </StatusLabel>
      {available !== undefined && (
        <StatusLabel status={available >= desired ? 'success' : 'warning'}>
          {t('Available: {{available}}', { available })}
        </StatusLabel>
      )}
      {upToDate !== undefined && (
        <StatusLabel status={upToDate >= desired ? 'success' : 'warning'}>
          {t('Up-to-date: {{upToDate}}', { upToDate })}
        </StatusLabel>
      )}

      {readyCondition && (
        <StatusLabel status={isReady ? 'success' : 'error'}>
          {isReady ? t('Ready') : t('Not Ready')}
        </StatusLabel>
      )}
      {paused && <StatusLabel status="warning">{t('Paused')}</StatusLabel>}
    </Box>
  );
}
