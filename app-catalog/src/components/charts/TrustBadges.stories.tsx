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

import { Box, Typography } from '@mui/material';
import { Meta, StoryFn } from '@storybook/react';
import React from 'react';
import { TrustBadges, type TrustMetadata } from './TrustBadges';

export default {
  title: 'components/charts/TrustBadges',
  component: TrustBadges,
} as Meta;

interface StoryProps {
  chart?: TrustMetadata;
  variant?: 'card' | 'details';
}

const Template: StoryFn<StoryProps> = args => <TrustBadges {...args} />;

export const Verified = Template.bind({});
Verified.args = {
  chart: { repository: { verified_publisher: true } },
  variant: 'details',
};

export const CNCFOfficialAndVerified = Template.bind({});
CNCFOfficialAndVerified.args = {
  chart: {
    cncf: true,
    official: true,
    repository: { verified_publisher: true },
  },
  variant: 'details',
};

export const PartiallyMarked = Template.bind({});
PartiallyMarked.args = {
  chart: { official: true, repository: { verified_publisher: false } },
  variant: 'details',
};

export const MetadataUnavailable = Template.bind({});
MetadataUnavailable.args = {
  chart: {},
  variant: 'details',
};

export const DetailStates = () => (
  <Box display="flex" flexDirection="column" gap={3} maxWidth={480}>
    <Box>
      <Typography variant="subtitle1">All trust badges</Typography>
      <TrustBadges
        chart={{
          cncf: true,
          official: true,
          repository: { verified_publisher: true },
        }}
        variant="details"
      />
    </Box>
    <Box>
      <Typography variant="subtitle1">Explicitly unmarked</Typography>
      <TrustBadges
        chart={{
          cncf: false,
          official: false,
          repository: { verified_publisher: false },
        }}
        variant="details"
      />
    </Box>
    <Box>
      <Typography variant="subtitle1">Metadata unavailable</Typography>
      <TrustBadges chart={{}} variant="details" />
    </Box>
  </Box>
);
