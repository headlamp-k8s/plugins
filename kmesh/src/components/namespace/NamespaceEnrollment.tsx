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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { SectionBox, StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Typography } from '@mui/material';

/**
 * Renders the Kmesh Enrollment status section in the Namespace detail view.
 * It checks for the `istio.io/dataplane-mode` label on the Namespace resource.
 */
export default function NamespaceEnrollment(props: {
  resource: InstanceType<typeof K8s.ResourceClasses.Namespace>;
}) {
  const { resource } = props;

  // We only want to render this for Namespaces
  if (!resource || resource.kind !== 'Namespace') {
    return null;
  }

  const labels = resource.metadata?.labels || {};
  const dataplaneMode = labels['istio.io/dataplane-mode'];
  const useWaypoint = labels['istio.io/use-waypoint'];

  const isEnrolled = dataplaneMode === 'Kmesh';

  return (
    <SectionBox title="Kmesh Enrollment">
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" sx={{ width: '120px', fontWeight: 'bold' }}>
            Dataplane Mode:
          </Typography>
          <StatusLabel status={isEnrolled ? 'success' : ''}>
            {isEnrolled ? 'Kmesh' : 'Not Enrolled'}
          </StatusLabel>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" sx={{ width: '120px', fontWeight: 'bold' }}>
            Waypoint:
          </Typography>
          <Typography variant="body2">
            {useWaypoint ? (
              useWaypoint
            ) : (
              <span style={{ color: 'text.secondary' }}>None assigned</span>
            )}
          </Typography>
        </Box>
      </Box>
    </SectionBox>
  );
}
