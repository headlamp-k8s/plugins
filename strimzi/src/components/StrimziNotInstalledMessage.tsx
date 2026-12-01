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

import React from 'react';
import { Box, Typography, Link } from '@mui/material';
import { SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';

/**
 * Shown in place of any Strimzi list view when the kafka.strimzi.io API
 * group is not present on the cluster (i.e. the Strimzi operator is not
 * installed).
 */
export function StrimziNotInstalledMessage() {
  return (
    <SectionBox title="Strimzi not detected">
      <Box sx={{ p: 2 }}>
        <Typography variant="body1" gutterBottom>
          The Strimzi operator was not found on this cluster. Install Strimzi to
          use this plugin.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          See the{' '}
          <Link
            href="https://strimzi.io/quickstarts/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Strimzi quick-start guide
          </Link>{' '}
          for installation instructions.
        </Typography>
      </Box>
    </SectionBox>
  );
}
