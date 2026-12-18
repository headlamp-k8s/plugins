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

import { configureStore } from '@reduxjs/toolkit';
import { Meta, StoryFn } from '@storybook/react';
import React, { ComponentProps } from 'react';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import ReleaseList from './List';

export default {
  title: 'components/release/List',
  component: ReleaseList,
} as Meta;

const mockReleases = [
  {
    name: 'example-release-11',
    namespace: 'default',
    chart: {
      metadata: {
        name: 'example-chart-1',
        version: '1.0.0',
        appVersion: '1.0.0',
        icon: 'https://via.placeholder.com/50',
      },
    },
    version: 1,
    info: {
      status: 'deployed',
      last_deployed: '2023-10-23T12:00:00Z',
    },
  },
  {
    name: 'example-release-2',
    namespace: 'default',
    chart: {
      metadata: {
        name: 'example-chart-2',
        version: '2.0.0',
        appVersion: '2.0.0',
        icon: 'https://via.placeholder.com/50',
      },
    },
    version: 2,
    info: {
      status: 'error',
      last_deployed: '2023-10-24T12:00:00Z',
    },
  },
];

const initialState = {
  filter: {
    namespaces: new Set<string>(),
  },
  config: {
    settings: {
      tableRowsPerPageOptions: [15, 25, 50],
    },
  },
  drawerMode: {
    isDetailDrawerEnabled: false,
  },
};

const mockStore = configureStore({
  reducer: (state = initialState) => state,
});

const Template: StoryFn<ComponentProps<typeof ReleaseList>> = args => (
  <Provider store={mockStore}>
    <BrowserRouter>
      <ReleaseList
        {...args}
        fetchReleases={args.fetchReleases || (() => Promise.resolve({ releases: mockReleases }))}
      />
    </BrowserRouter>
  </Provider>
);

export const Default = Template.bind({});
Default.args = {
  fetchReleases: () => Promise.resolve({ releases: mockReleases }),
};
