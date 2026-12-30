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

import './StorybookMocks';
import { lightTheme } from '@kinvolk/headlamp-plugin/lib/components/App/defaultAppThemes';
import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';

/**
 * Mock state matching the slices of Headlamp's global Redux store that the
 * common components read. It is a stable reference so react-redux does not
 * trigger infinite re-renders with useSyncExternalStore.
 */
const mockState = {
  filter: { search: '', namespaces: new Set(['default']) },
  ui: { theme: 'dark', views: {}, sidebar: { isFull: true } },
  clusterAction: {},
  config: { settings: { tableRowsPerPageOptions: [15, 25, 50] } },
  plugins: {},
  actionButtons: { headerActions: [], headerActionsProcessors: [] },
  notifications: {},
  theme: {},
  resourceTable: {
    tableColumnsProcessors: [],
  },
  detailsViewSection: {
    detailViews: [],
    detailsViewSections: [],
    detailsViewSectionsProcessors: [],
  },
  routes: {},
  sidebar: {},
  detailsViewSections: {
    detailViews: [],
    detailsViewSections: [],
    detailsViewSectionsProcessors: [],
  },
  eventCallbackReducer: {},
  pluginConfigs: {},
  overviewCharts: {},
  drawerMode: {},
  graphView: {},
  clusterProvider: {},
  activity: {},
  projects: {},
  shortcuts: {
    shortcuts: {
      GLOBAL_SEARCH: { key: '/' },
      CLUSTER_CHOOSER: { key: 'ctrl+shift+l' },
      TABLE_COLUMN_FILTERS: { key: 'alt+shift+t' },
      LOG_VIEWER_SEARCH: { key: 'ctrl+shift+f' },
    },
    isShortcutsDialogOpen: false,
  },
  namespaces: {
    namespaces: ['default'],
    selected: ['default'],
  },
  cluster: {
    cluster: 'main',
  },
};

const mockStore = {
  getState: () => mockState,
  subscribe: () => () => {},
  dispatch: () => {},
  replaceReducer: () => {},
  [Symbol.observable]: function () {
    return this;
  },
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const theme = createMuiTheme(lightTheme);

/** Providers the Kueue pages need to render in Storybook without a cluster. */
export function TestProvider({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={mockStore as any}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <MemoryRouter>{children}</MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </Provider>
  );
}
