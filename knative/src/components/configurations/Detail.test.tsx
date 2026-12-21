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
import { ConfigurationDetail } from './Detail';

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
  useParams: () => ({ name: 'my-ksvc', namespace: 'orders' }),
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
  KnativeConfiguration: {},
}));

vi.mock('../common/ConditionsSection', () => ({
  default: () => <div>conditions</div>,
}));

vi.mock('../common/NotInstalledBanner', () => ({
  NotInstalledBanner: () => <div>not-installed</div>,
}));

/**
 * Renders the page and returns the rows it builds for a Configuration, by row name.
 *
 * @param configuration - The Configuration the grid has loaded.
 * @returns The rows, keyed by their name.
 */
function rowsFor(configuration: unknown) {
  render(<ConfigurationDetail />);
  const rows = grid.extraInfo!(configuration) ?? [];
  return new Map(rows.map(row => [row.name, row]));
}

const configuration = {
  metadata: { name: 'my-ksvc', namespace: 'orders' },
  cluster: 'cluster-a',
  parentService: 'my-ksvc',
  spec: { template: { spec: { containerConcurrency: 10, timeoutSeconds: 300 } } },
  status: {
    latestCreatedRevisionName: 'my-ksvc-00003',
    latestReadyRevisionName: 'my-ksvc-00002',
    conditions: [{ type: 'Ready', status: 'True' }],
  },
};

describe('ConfigurationDetail', () => {
  it('shows the Service, both latest revisions and the template settings', () => {
    const rows = rowsFor(configuration);

    expect([...rows.keys()]).toEqual([
      'Service',
      'Latest Created Revision',
      'Latest Ready Revision',
      'Container Concurrency',
      'Timeout (Seconds)',
    ]);
    expect(rows.get('Container Concurrency')!.value).toBe(10);
    expect(rows.get('Timeout (Seconds)')!.value).toBe(300);
  });

  it('sends each revision to its own page, and the Service to the Knative Service page', () => {
    const rows = rowsFor(configuration);

    const created = render(<>{rows.get('Latest Created Revision')!.value}</>).container;
    expect(created.textContent).toBe('my-ksvc-00003');
    expect(created.querySelector('a')?.getAttribute('href')).toBe('#revisionDetails');

    const ready = render(<>{rows.get('Latest Ready Revision')!.value}</>).container;
    expect(ready.textContent).toBe('my-ksvc-00002');

    const service = render(<>{rows.get('Service')!.value}</>).container;
    expect(service.querySelector('a')?.getAttribute('href')).toBe('#kserviceDetails');
  });

  it('shows a dash for a revision the Configuration has not produced yet', () => {
    const rows = rowsFor({ ...configuration, status: {} });

    expect(rows.get('Latest Created Revision')!.value).toBe('-');
    expect(rows.get('Latest Ready Revision')!.value).toBe('-');
  });

  it('names the template settings Default when the Configuration leaves them unset', () => {
    const rows = rowsFor({ ...configuration, spec: {} });

    expect(rows.get('Container Concurrency')!.value).toBe('Default');
    expect(rows.get('Timeout (Seconds)')!.value).toBe('Default');
  });

  it('keeps a container concurrency of 0, which Knative reads as unbounded', () => {
    const rows = rowsFor({
      ...configuration,
      spec: { template: { spec: { containerConcurrency: 0 } } },
    });

    expect(rows.get('Container Concurrency')!.value).toBe(0);
  });

  it('adds the conditions section only when the Configuration has conditions', () => {
    render(<ConfigurationDetail />);

    expect(grid.extraSections!(configuration).map(section => section.id)).toEqual([
      'knative.configuration-conditions',
    ]);
    expect(grid.extraSections!({ ...configuration, status: {} })).toEqual([]);
  });

  it('shows the banner instead of the grid when Serving is not installed', () => {
    context.installed = false;
    try {
      expect(render(<ConfigurationDetail />).container.textContent).toBe('not-installed');
    } finally {
      context.installed = true;
    }
  });
});
