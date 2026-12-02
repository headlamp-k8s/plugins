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
import { ClusterClass } from '../../resources/clusterclass';

export function ClusterClassGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation();
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== ClusterClass.kind || !kubeObject.jsonData) {
    return null;
  }

  const cc = kubeObject as ClusterClass;
  const spec = cc.jsonData?.spec as any;
  const infraRefName = cc.infrastructureRef?.name;
  const cpRefName = cc.controlPlaneRef?.name;

  const mdsCount = spec?.workers?.machineDeployments?.length || 0;
  const mpsCount = spec?.workers?.machinePools?.length || 0;

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="cc-glance">
      {infraRefName && (
        <StatusLabel status="">{t('Infra: {{name}}', { name: infraRefName })}</StatusLabel>
      )}
      {cpRefName && <StatusLabel status="">{t('CP: {{name}}', { name: cpRefName })}</StatusLabel>}
      <StatusLabel status="">{t('MDs: {{count}}', { count: mdsCount })}</StatusLabel>
      <StatusLabel status="">{t('MPs: {{count}}', { count: mpsCount })}</StatusLabel>
    </Box>
  );
}
