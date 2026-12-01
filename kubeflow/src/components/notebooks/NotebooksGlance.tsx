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
import { NotebookClass } from '../../resources/notebook';
import { NotebookStatusBadge } from '../common/NotebookStatusBadge';
import { NotebookTypeBadge } from '../common/NotebookTypeBadge';

/**
 * Renders a brief "glance" summary for a Notebook on the map.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function NotebooksGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation('kubeflow');
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== NotebookClass.kind || !kubeObject.jsonData) {
    return null;
  }

  const nb = kubeObject as NotebookClass;
  const image = nb.containerImage;

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="notebook-glance">
      <NotebookStatusBadge jsonData={nb.jsonData} />
      {image && (
        <StatusLabel status="">
          <NotebookTypeBadge image={image} />
        </StatusLabel>
      )}
      <StatusLabel status="">
        {t('kubeflow|Ready: {{ready}}/{{total}}', { ready: nb.readyReplicas, total: 1 })}
      </StatusLabel>
    </Box>
  );
}
