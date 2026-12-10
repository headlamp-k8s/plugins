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

import { lightTheme } from '@kinvolk/headlamp-plugin/lib/components/App/defaultAppThemes';
import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import { ThemeProvider } from '@mui/material/styles';
import { configureStore } from '@reduxjs/toolkit';
import { render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ChartsList } from './List';

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    useTranslation: () => ({ t: (key: string) => key }),
  };
});

// The real module imports the plugin entry point, which fetches catalogs on load.
vi.mock('../../api/charts', () => ({
  fetchChartIcon: vi.fn(),
  fetchChartsFromArtifact: vi.fn(),
}));

vi.mock('./EditorDialog', () => ({
  EditorDialog: () => null,
}));

const store = configureStore({
  reducer: (
    state = {
      config: { settings: { tableRowsPerPageOptions: [15, 25, 50] } },
      drawerMode: { isDetailDrawerEnabled: false },
      pluginConfigs: { 'app-catalog': { showOnlyVerified: false } },
    }
  ) => state,
});

const packages = [
  {
    package_id: 'trusted',
    name: 'trusted-chart',
    version: '1.0.0',
    description: 'A trusted chart.',
    cncf: true,
    repository: { name: 'trusted-repo', verified_publisher: true },
  },
  {
    package_id: 'unmarked',
    name: 'unmarked-chart',
    version: '1.0.0',
    description: 'An unmarked chart.',
    repository: { name: 'unmarked-repo', verified_publisher: false },
  },
];

function fetchCharts() {
  return Promise.resolve({
    data: { packages, facets: [{ title: 'Category', options: [] }] },
    total: packages.length,
  });
}

function getCard(chartName: string) {
  const card = screen.getByRole('heading', { level: 2, name: chartName }).closest('.MuiCard-root');
  expect(card).toBeTruthy();
  return card as HTMLElement;
}

describe('ChartsList trust badges', () => {
  it('shows only the badges that apply on each chart card', async () => {
    render(
      <Provider store={store}>
        <ThemeProvider theme={createMuiTheme(lightTheme)}>
          <MemoryRouter>
            <ChartsList fetchCharts={fetchCharts} />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );
    await screen.findByText('A trusted chart.');

    const trustedBadges = within(getCard('trusted-chart')).getAllByRole('img', {
      name: /CNCF Project|Verified Publisher/,
    });
    expect(trustedBadges.map(badge => badge.getAttribute('aria-label'))).toEqual([
      'CNCF Project',
      'Verified Publisher',
    ]);
    for (const badge of trustedBadges) {
      expect(badge.hasAttribute('tabindex')).toBe(false);
    }

    const unmarkedCard = getCard('unmarked-chart');
    expect(
      within(unmarkedCard).queryByRole('group', { name: 'Chart trust information' })
    ).toBeNull();
    expect(within(unmarkedCard).queryByText(/not marked|not available/)).toBeNull();
  });
});
