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
import { getMachineConditions, getMachineStatus, Machine } from '../../resources/machine';
import { getPhaseStatus } from '../common/util';

/**
 * Renders a brief "glance" summary for a Machine on the map.
 * Displays phase, cluster, readiness (Unknown until Ready condition is reported), versions, IPs, and provider info.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function MachineGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation();
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== Machine.kind || !kubeObject.jsonData) {
    return null;
  }

  const data = kubeObject.jsonData;
  const spec = data.spec ?? {};
  const status = getMachineStatus(data);
  if (!status) {
    return null;
  }

  const conditions = getMachineConditions(data);
  const clusterName =
    spec.clusterName || data.metadata?.labels?.['cluster.x-k8s.io/cluster-name'] || t('Unknown');
  const version: string | undefined = spec.version;

  const readyCondition = getCondition(conditions, 'Available') ?? getCondition(conditions, 'Ready');

  const internalIP = status.addresses?.find(addr => addr.type === 'InternalIP')?.address || null;
  const externalIP = status.addresses?.find(addr => addr.type === 'ExternalIP')?.address || null;

  const nodeRef = status.nodeRef?.name;
  const osImage = status.nodeInfo?.osImage;
  const infraRef = spec.infrastructureRef;
  const provider = infraRef?.kind;
  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="machine-glance">
      <StatusLabel status="">{t('Cluster: {{name}}', { name: clusterName })}</StatusLabel>
      <StatusLabel status={getPhaseStatus(status?.phase ?? '')}>
        {`${status?.phase ?? t('Unknown')}`}
      </StatusLabel>
      {!readyCondition || readyCondition.status === 'Unknown' ? (
        <StatusLabel status="warning">{t('Unknown')}</StatusLabel>
      ) : (
        <StatusLabel status={readyCondition.status === 'True' ? 'success' : 'error'}>
          {readyCondition.status === 'True' ? t('Ready') : t('Not Ready')}
        </StatusLabel>
      )}
      {version && <StatusLabel status="">{t('k8s: {{version}}', { version })}</StatusLabel>}
      {provider && <StatusLabel status="">{t('Provider: {{provider}}', { provider })}</StatusLabel>}
      {osImage && <StatusLabel status="">{t('OS: {{osImage}}', { osImage })}</StatusLabel>}
      {nodeRef && <StatusLabel status="">{t('Node: {{node}}', { node: nodeRef })}</StatusLabel>}
      {internalIP && (
        <StatusLabel status="">{t('Internal IP: {{ip}}', { ip: internalIP })}</StatusLabel>
      )}
      {externalIP && (
        <StatusLabel status="">{t('External IP: {{ip}}', { ip: externalIP })}</StatusLabel>
      )}
    </Box>
  );
}
