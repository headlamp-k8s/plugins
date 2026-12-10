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

import { Box } from '@mui/material';
import { configureStore } from '@reduxjs/toolkit';
import { Meta, StoryFn } from '@storybook/react';
import { http, HttpResponse } from 'msw';
import { Provider } from 'react-redux';
import { MemoryRouter, Route } from 'react-router-dom';
import { VANILLA_HELM_REPO } from '../../constants/catalog';
import ChartDetails from './Details';

const store = configureStore({
  reducer: (
    state = {
      config: { settings: { tableRowsPerPageOptions: [15, 25, 50] } },
      drawerMode: { isDetailDrawerEnabled: false },
      pluginConfigs: {},
    }
  ) => state,
});

export default {
  title: 'components/charts/Details',
  component: ChartDetails,
} as Meta;

interface ChartFixture {
  name: string;
  description: string;
  app_version: string;
  maintainers: Array<{ name: string; email: string }>;
  home_url: string;
  package_id: string;
  version: string;
  readme: string;
  cncf?: boolean;
  official?: boolean;
  repository: {
    cncf?: boolean;
    official?: boolean;
    verified_publisher?: boolean;
  };
}

interface StoryProps {
  chart: ChartFixture;
}

const baseChart: ChartFixture = {
  name: 'prometheus',
  description:
    'Prometheus monitoring system and time series database for collecting application and infrastructure metrics.',
  app_version: 'v2.54.1',
  maintainers: [{ name: 'Prometheus Community', email: 'maintainers@example.com' }],
  home_url: 'https://prometheus.io/',
  package_id: 'prometheus-community-prometheus',
  version: '25.28.0',
  readme:
    '# Prometheus\n\nPrometheus collects and stores metrics as time series data, and supports flexible queries and alerting.',
  repository: {},
};

const Template: StoryFn<StoryProps> = () => (
  <Box
    component="main"
    id="main"
    sx={{ bgcolor: 'background.default', color: 'text.primary', minHeight: '100vh', m: -1 }}
  >
    <Provider store={store}>
      <MemoryRouter initialEntries={['/helm/prometheus-community/charts/prometheus']}>
        <Route path="/helm/:repoName/charts/:chartName">
          <ChartDetails vanillaHelmRepo={VANILLA_HELM_REPO} />
        </Route>
      </MemoryRouter>
    </Provider>
  </Box>
);

function chartResponse(chart: ChartFixture) {
  return [
    http.get('http://localhost:4466/externalproxy', () => {
      return HttpResponse.json(chart);
    }),
  ];
}

export const AllTrustBadges = Template.bind({});
AllTrustBadges.args = {
  chart: {
    ...baseChart,
    cncf: true,
    official: true,
    repository: { verified_publisher: true },
  },
};
AllTrustBadges.parameters = {
  msw: {
    handlers: chartResponse(AllTrustBadges.args.chart),
  },
};

export const NoTrustBadges = Template.bind({});
NoTrustBadges.args = {
  chart: {
    ...baseChart,
    repository: { verified_publisher: false },
  },
};
NoTrustBadges.parameters = {
  msw: {
    handlers: chartResponse(NoTrustBadges.args.chart),
  },
};

export const VerifiedPublisherOnly = Template.bind({});
VerifiedPublisherOnly.args = {
  chart: {
    ...baseChart,
    repository: { verified_publisher: true },
  },
};
VerifiedPublisherOnly.parameters = {
  msw: {
    handlers: chartResponse(VerifiedPublisherOnly.args.chart),
  },
};
