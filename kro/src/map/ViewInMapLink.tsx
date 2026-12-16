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

import { Icon } from '@iconify/react';
import { Router } from '@kinvolk/headlamp-plugin/lib';
import { Button } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';

/**
 * Link to Headlamp's global Map view focused on one node. The kro map
 * source registers RGDs, instances, and kro-managed resources by uid,
 * so any of their uids can be targeted with the map's ?node= parameter.
 *
 * @param props.nodeId - uid of the node to focus in the Map.
 * @param props.label - Button label; defaults to "View in Map".
 * @returns A button linking into the global Map view.
 */
export default function ViewInMapLink(props: { nodeId: string; label?: string }) {
  const { nodeId, label } = props;
  return (
    <Button
      component={RouterLink}
      to={`${Router.createRouteURL('map')}?node=${encodeURIComponent(nodeId)}`}
      startIcon={<Icon icon="mdi:map" />}
      size="small"
      color="primary"
    >
      {label ?? 'View in Map'}
    </Button>
  );
}
