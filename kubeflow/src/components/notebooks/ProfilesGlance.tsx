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
import { ProfileClass } from '../../resources/profile';
import { ProfileStatusBadge } from '../common/ProfileStatusBadge';

/**
 * Renders a brief "glance" summary for a Profile on the map.
 *
 * @param props - Component properties.
 * @param props.node - The map node containing the resource.
 */
export function ProfilesGlance({ node }: { node: GraphNode }) {
  const { t } = useTranslation('kubeflow');
  const kubeObject = node?.kubeObject;
  if (!kubeObject || kubeObject.kind !== ProfileClass.kind || !kubeObject.jsonData) {
    return null;
  }

  const profile = kubeObject as ProfileClass;
  const owner = profile.owner?.name;

  return (
    <Box display="flex" gap={1} alignItems="center" mt={2} flexWrap="wrap" key="profile-glance">
      <ProfileStatusBadge jsonData={profile.jsonData} />
      {owner && <StatusLabel status="">{t('kubeflow|Owner: {{owner}}', { owner })}</StatusLabel>}
    </Box>
  );
}
