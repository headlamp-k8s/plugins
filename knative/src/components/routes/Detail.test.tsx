/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type { NameValueTableRow } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RouteDetail } from './Detail';

/** The props of Headlamp's `DetailsGrid` that the test records. */
type GridProps = {
  /** Builds the rows shown below the metadata, for the loaded item. */
  extraInfo?: (item: unknown) => NameValueTableRow[] | null;
  /** Builds the sections shown after the rows, for the loaded item. */
  extraSections?: (item: unknown) => { id: string }[];
};

const grid = vi.hoisted(() => ({} as GridProps));
const context = vi.hoisted(() => ({ installed: true }));

vi.mock('../../hooks/useClusters', () => ({
  useClusters: () => ['cluster-a'],
}));

vi.mock('../../hooks/useKnativeInstalled', () => ({
  useKnativeInstalled: () => ({
    isKnativeInstalled: context.installed,
    isKnativeCheckLoading: false,
  }),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ name: 'my-route', namespace: 'orders' }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  DetailsGrid: ({ extraInfo, extraSections }: GridProps) => {
    grid.extraInfo = extraInfo;
    grid.extraSections = extraSections;
    return <div>details-grid</div>;
  },
  Link: ({ routeName, children }: { routeName: string; children: React.ReactNode }) => (
    <a href={`#${routeName}`}>{children}</a>
  ),
}));

vi.mock('../../resources/knative', () => ({
  KnativeRoute: {},
}));

vi.mock('../common/ConditionsSection', () => ({
  default: () => <div>conditions</div>,
}));

vi.mock('../common/NotInstalledBanner', () => ({
  NotInstalledBanner: () => <div>not-installed</div>,
}));

vi.mock('../common/ResourceListCells', () => ({
  ExternalUrl: ({ url }: { url?: string }) => <span>{url ?? '-'}</span>,
}));

/**
 * Renders the page and returns the rows it builds for a Route, by row name.
 *
 * @param route - The Route the grid has loaded.
 * @returns The rows, keyed by their name.
 */
function rowsFor(route: unknown) {
  render(<RouteDetail />);
  const rows = grid.extraInfo!(route) ?? [];
  return new Map(rows.map(row => [row.name, row]));
}

const route = {
  metadata: { name: 'my-route', namespace: 'orders' },
  cluster: 'cluster-a',
  parentService: 'my-ksvc',
  url: 'https://my-ksvc.orders.example.com',
  traffic: [{ revisionName: 'my-ksvc-00002', percent: 100 }],
  status: { conditions: [{ type: 'Ready', status: 'True' }] },
};

describe('RouteDetail', () => {
  it('shows the Service, the URL and the traffic split of the Route', () => {
    const rows = rowsFor(route);

    expect([...rows.keys()]).toEqual(['Service', 'URL', 'Traffic']);
    expect(render(<>{rows.get('URL')!.value}</>).container.textContent).toBe(
      'https://my-ksvc.orders.example.com'
    );
    expect(rows.get('Traffic')!.value).toBe('100% my-ksvc-00002');
  });

  it('links the Service to its Knative Service page', () => {
    const rows = rowsFor(route);

    const { container } = render(<>{rows.get('Service')!.value}</>);
    expect(container.textContent).toBe('my-ksvc');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('#kserviceDetails');
  });

  it('leaves the Service as a dash when the Route names none', () => {
    const rows = rowsFor({ ...route, parentService: undefined });

    expect(rows.get('Service')!.value).toBe('-');
  });

  it('falls back to a dash when the Route carries no traffic yet', () => {
    const rows = rowsFor({ ...route, traffic: [] });

    expect(rows.get('Traffic')!.value).toBe('-');
  });

  it('adds the conditions section only when the Route has conditions', () => {
    render(<RouteDetail />);

    expect(grid.extraSections!(route).map(section => section.id)).toEqual([
      'knative.route-conditions',
    ]);
    expect(grid.extraSections!({ ...route, status: {} })).toEqual([]);
  });

  it('shows the banner instead of the grid when Serving is not installed', () => {
    context.installed = false;
    try {
      expect(render(<RouteDetail />).container.textContent).toBe('not-installed');
    } finally {
      context.installed = true;
    }
  });
});
