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
import { act, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { Provider } from 'react-redux';
import { MemoryRouter, Route } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VANILLA_HELM_REPO } from '../../constants/catalog';
import ChartDetails from './Details';

const { mockFetchChartDetail } = vi.hoisted(() => ({
  mockFetchChartDetail: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    Router: {
      ...actual.Router,
      createRouteURL: () => '/charts',
    },
    useTranslation: () => ({ t: (key: string) => key }),
  };
});

vi.mock('../../api/charts', () => ({
  fetchChartDetailFromArtifact: mockFetchChartDetail,
}));

vi.mock('./EditorDialog', () => ({
  EditorDialog: () => null,
}));

const store = configureStore({
  reducer: (
    state = {
      config: { settings: { tableRowsPerPageOptions: [15, 25, 50] } },
      drawerMode: { isDetailDrawerEnabled: false },
      pluginConfigs: {},
    }
  ) => state,
});

const baseChart = {
  name: 'prometheus',
  description: 'Prometheus monitoring system and time series database.',
  app_version: 'v2.54.1',
  maintainers: [{ name: 'Prometheus Community', email: 'maintainers@example.com' }],
  home_url: 'https://prometheus.io/',
  package_id: 'prometheus-community-prometheus',
  version: '25.28.0',
  readme: '# Prometheus\n\nPrometheus collects metrics.\n\n## Install\n\nRun helm install.',
  repository: {},
};

async function renderDetails(chart: Partial<typeof baseChart> & Record<string, unknown>) {
  mockFetchChartDetail.mockResolvedValue(chart);
  // Headlamp's Layout wraps plugin routes in <main id="main">, so landmarks are checked in it.
  const view = render(
    <Provider store={store}>
      <ThemeProvider theme={createMuiTheme(lightTheme)}>
        <MemoryRouter initialEntries={['/helm/prometheus-community/charts/prometheus']}>
          <main id="main">
            <Route path="/helm/:repoName/charts/:chartName">
              <ChartDetails vanillaHelmRepo={VANILLA_HELM_REPO} />
            </Route>
          </main>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>
  );
  await screen.findByText(chart.description);
  return view;
}

describe('ChartDetails accessibility', () => {
  beforeEach(() => {
    mockFetchChartDetail.mockReset();
  });

  it.each([
    {
      name: 'all badges',
      chart: {
        ...baseChart,
        cncf: true,
        official: true,
        repository: { verified_publisher: true },
      },
      expectedBadgeNames: ['CNCF Project', 'Official Chart', 'Verified Publisher'],
      expectedNotes: [],
    },
    {
      name: 'no badges',
      chart: {
        ...baseChart,
        repository: { verified_publisher: false },
      },
      expectedBadgeNames: [],
      expectedNotes: [
        'Publisher is not marked as verified.',
        'Official chart metadata is not available.',
        'CNCF project metadata is not available.',
      ],
    },
    {
      name: 'verified only',
      chart: {
        ...baseChart,
        repository: { verified_publisher: true },
      },
      expectedBadgeNames: ['Verified Publisher'],
      expectedNotes: [
        'Official chart metadata is not available.',
        'CNCF project metadata is not available.',
      ],
    },
    {
      name: 'metadata unavailable',
      chart: { ...baseChart, repository: undefined },
      expectedBadgeNames: [],
      expectedNotes: ['Trust metadata is not available for this chart.'],
    },
  ])(
    'exposes the $name state without accessibility violations',
    async ({ chart, expectedBadgeNames, expectedNotes }) => {
      await renderDetails(chart);

      expect(document.querySelectorAll('main')).toHaveLength(1);
      expect(screen.getByRole('heading', { level: 1, name: 'prometheus' })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 2, name: 'Readme' })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 3, name: 'Prometheus' })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 4, name: 'Install' })).toBeTruthy();

      const trustGroup = screen.getByRole('group', { name: 'Chart trust information' });
      const badges = within(trustGroup).queryAllByRole('img');
      expect(badges.map(badge => badge.getAttribute('aria-label'))).toEqual(expectedBadgeNames);
      for (const badge of badges) {
        expect(badge.tabIndex).toBe(0);
        expect(badge.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
      }
      for (const note of expectedNotes) {
        expect(within(trustGroup).getByText(note)).toBeTruthy();
      }

      const results = await axe.run(document.body, {
        rules: {
          'color-contrast': { enabled: false },
        },
      });
      expect(results.violations).toEqual([]);
    }
  );

  it('mounts an empty polite status before announcing loaded trust metadata', async () => {
    let resolveChart: (chart: typeof baseChart) => void = () => {};
    mockFetchChartDetail.mockReturnValue(
      new Promise<typeof baseChart>(resolve => {
        resolveChart = resolve;
      })
    );

    render(
      <Provider store={store}>
        <ThemeProvider theme={createMuiTheme(lightTheme)}>
          <MemoryRouter initialEntries={['/helm/prometheus-community/charts/prometheus']}>
            <main id="main">
              <Route path="/helm/:repoName/charts/:chartName">
                <ChartDetails vanillaHelmRepo={VANILLA_HELM_REPO} />
              </Route>
            </main>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('');

    await act(async () => {
      resolveChart({
        ...baseChart,
        repository: { verified_publisher: false },
      });
    });

    expect(status.textContent).toBe(
      'Publisher is not marked as verified. Official chart metadata is not available. CNCF project metadata is not available.'
    );
  });
});
