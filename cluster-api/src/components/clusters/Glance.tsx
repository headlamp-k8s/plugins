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
import {
  getClusterConditions,
  getClusterControlPlaneStatus,
  getClusterInitialization,
  getClusterWorkerStatus,
} from '../../resources/cluster';
import { Cluster } from '../../resources/cluster';
import { getCondition } from '../../resources/common';
import { getPhaseStatus } from '../common/util';

/**
 * Renders a brief "glance" summary for a Cluster on the map.
 * Displays phase, provider, Kubernetes version, endpoint, init/provision flags, replica counts, and Ready condition.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function ClusterGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation();
  if (node.kubeObject?.kind !== Cluster.kind) {
    return null;
  }

  const data = node.kubeObject.jsonData;
  const spec = data?.spec ?? {};
  const status = data?.status ?? {};

  const infraRef = spec.infrastructureRef;
  const providerName = infraRef?.kind;

  const phase: string = status.phase || t('Unknown');

  const cpEndpoint = spec.controlPlaneEndpoint;
  const endpointStr = cpEndpoint?.host ? `${cpEndpoint.host}:${cpEndpoint.port ?? 6443}` : null;

  const initialization = getClusterInitialization(data);
  const infraProvisioned = initialization?.infrastructureProvisioned;
  const cpInitialized = initialization?.controlPlaneInitialized;
  const paused: boolean = spec.paused === true;

  const cpStatus = getClusterControlPlaneStatus(data);
  const workerStatus = getClusterWorkerStatus(data);

  const conditions = getClusterConditions(data);
  const readyCondition = getCondition(conditions, 'Available') ?? getCondition(conditions, 'Ready');
  const isReady = readyCondition?.status === 'True';

  const k8sVersion = spec.topology?.version ?? null;
  const clusterClassName = spec?.topology?.class ?? spec?.topology?.classRef?.name;

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="cluster-glance">
      {clusterClassName && (
        <StatusLabel status="">
          {t('Class: {{className}}', { className: clusterClassName })}
        </StatusLabel>
      )}
      {k8sVersion && <StatusLabel status="">{`${k8sVersion}`}</StatusLabel>}
      <StatusLabel status={getPhaseStatus(status.phase || 'Unknown')}>{`${phase}`}</StatusLabel>
      {providerName && (
        <StatusLabel status="">
          {t('Provider: {{provider}}', { provider: providerName })}
        </StatusLabel>
      )}
      {endpointStr && (
        <StatusLabel status="">
          {t('Endpoint: {{endpoint}}', { endpoint: endpointStr })}
        </StatusLabel>
      )}
      {infraProvisioned !== undefined && (
        <StatusLabel status={infraProvisioned ? 'success' : 'warning'}>
          {infraProvisioned ? t('Infra: Provisioned') : t('Infra: Not Provisioned')}
        </StatusLabel>
      )}
      {cpInitialized !== undefined && (
        <StatusLabel status={cpInitialized ? 'success' : 'warning'}>
          {cpInitialized ? t('CP: Initialized') : t('CP: Not Initialized')}
        </StatusLabel>
      )}
      {cpStatus && (
        <StatusLabel
          status={cpStatus.readyReplicas === cpStatus.desiredReplicas ? 'success' : 'warning'}
        >
          {t('CPs: {{ready}} / {{desired}}', {
            ready: cpStatus.readyReplicas ?? 0,
            desired: cpStatus.desiredReplicas ?? cpStatus.replicas ?? '?',
          })}
        </StatusLabel>
      )}
      {workerStatus && (
        <StatusLabel
          status={
            workerStatus.readyReplicas === workerStatus.desiredReplicas ? 'success' : 'warning'
          }
        >
          {t('Workers: {{ready}}/{{desired}}', {
            ready: workerStatus.readyReplicas ?? 0,
            desired: workerStatus.desiredReplicas ?? workerStatus.replicas ?? '?',
          })}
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
