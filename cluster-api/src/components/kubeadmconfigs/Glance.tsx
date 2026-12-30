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
import { GraphNode } from '@kinvolk/headlamp-plugin/lib/components/resourceMap/graph/graphModel';
import { Box } from '@mui/system';
import { getCondition } from '../../resources/common';
import { getKCConditions, KubeadmConfig } from '../../resources/kubeadmconfig';
import { renderConditionStatus } from '../common/util';

/**
 * Renders a brief "glance" summary for a KubeadmConfig on the map.
 * Displays the readiness status of the configuration.
 * Missing Ready condition and unset status.ready are shown as Unknown (same as list/detail), not Not Ready.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function KubeadmConfigGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation();
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== KubeadmConfig.kind || !kubeObject.jsonData) {
    return null;
  }

  const kc = kubeObject as KubeadmConfig;
  const readyBool = kc.status?.ready;
  const conditions = getKCConditions(kc.jsonData);
  const readyCondition = getCondition(conditions, 'Ready');
  const readyValue = typeof readyBool === 'boolean' ? (readyBool ? 'true' : 'false') : undefined;

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="kc-glance">
      {renderConditionStatus(readyValue, readyCondition, {
        trueLabel: t('Ready'),
        falseLabel: t('Not Ready'),
        unknownLabel: t('Unknown'),
        trueStatus: 'success',
        falseStatus: 'error',
      })}
    </Box>
  );
}
