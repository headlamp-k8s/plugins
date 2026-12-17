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
import { ClusterApiMachineDrainRule, MachineDrainRule } from '../../resources/machinedrainrule';

/**
 * Renders a brief "glance" summary for a MachineDrainRule on the map.
 * Displays the drain behavior and execution order.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function MachineDrainRuleGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation();
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== MachineDrainRule.kind || !kubeObject.jsonData) {
    return null;
  }

  const mdr = kubeObject as MachineDrainRule;
  const data = mdr.jsonData as ClusterApiMachineDrainRule;
  const spec = data?.spec;

  const behavior = spec?.drain?.behavior || t('Unknown');
  const order = spec?.drain?.order !== undefined ? spec?.drain?.order.toString() : t('None');

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="mdr-glance">
      <StatusLabel status="">{t('Behavior: {{behavior}}', { behavior })}</StatusLabel>
      <StatusLabel status="">{t('Order: {{order}}', { order })}</StatusLabel>
    </Box>
  );
}
