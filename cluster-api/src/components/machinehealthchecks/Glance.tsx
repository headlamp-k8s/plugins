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
  ClusterApiMachineHealthCheck,
  MachineHealthCheck,
} from '../../resources/machinehealthcheck';

/**
 * Renders a brief "glance" summary for a MachineHealthCheck on the map.
 * Displays target cluster, healthy machines count, and health thresholds.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function MachineHealthCheckGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation();
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== MachineHealthCheck.kind || !kubeObject.jsonData) {
    return null;
  }

  const mhc = kubeObject as MachineHealthCheck;
  const data = mhc.jsonData as ClusterApiMachineHealthCheck;
  const spec = data?.spec;
  const status = data?.status;

  const clusterName = spec?.clusterName || t('Unknown');
  const expected = status?.expectedMachines;
  const healthy = status?.currentHealthy;
  const hasHealthCounts = typeof expected === 'number' && typeof healthy === 'number';

  const maxUnhealthy = spec?.maxUnhealthy;
  const unhealthyRange = spec?.unhealthyRange;
  const nodeStartupTimeout =
    spec?.nodeStartupTimeout || spec?.checks?.nodeStartupTimeoutSeconds || t('Unknown');

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="mhc-glance">
      <StatusLabel status="">{t('Cluster: {{clusterName}}', { clusterName })}</StatusLabel>
      <StatusLabel
        status={hasHealthCounts ? (healthy >= expected ? 'success' : 'error') : 'warning'}
      >
        {hasHealthCounts
          ? t('Healthy: {{healthy}}/{{expected}}', { healthy, expected })
          : t('Healthy: unknown')}
      </StatusLabel>
      {maxUnhealthy !== undefined && maxUnhealthy !== null && (
        <StatusLabel status="">
          {t('Max Unhealthy: {{maxUnhealthy}}', { maxUnhealthy })}
        </StatusLabel>
      )}
      {unhealthyRange && (
        <StatusLabel status="">
          {t('Unhealthy Range: {{unhealthyRange}}', { unhealthyRange })}
        </StatusLabel>
      )}
      <StatusLabel status="">
        {t('Timeout: {{nodeStartupTimeout}}', { nodeStartupTimeout })}
      </StatusLabel>
    </Box>
  );
}
