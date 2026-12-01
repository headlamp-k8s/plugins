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
import { PodDefaultClass } from '../../resources/podDefault';

/**
 * Renders a brief "glance" summary for a PodDefault on the map.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function PodDefaultsGlance({ node }: { node: GraphNode }) {
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== PodDefaultClass.kind || !kubeObject.jsonData) {
    return null;
  }

  const pd = kubeObject as PodDefaultClass;
  const desc = pd.desc;

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="poddefault-glance">
      {desc && <StatusLabel status="">{desc}</StatusLabel>}
    </Box>
  );
}
