/*
 * Copyright 2025 The Headlamp Authors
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

// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Applications from './applications';
import ApplicationDetailView from './applications/ApplicationDetailView';
import EnvironmentDetailView from './environments/EnvironmentDetailView';
import Overview from './radius-overview';
import Resources from './resources';

interface Column {
  header: string;
  accessorKey?: string;
  Cell?: (props: { row: { original: Record<string, unknown> } }) => ReactNode;
}

const id = (group: string, type: string, name: string) =>
  `/planes/radius/local/resourceGroups/${group}/providers/Applications.Core/${type}/${name}`;

const defaultEnv = id('default', 'environments', 'main');
const prodEnv = id('prod', 'environments', 'main');
const defaultApp = id('default', 'applications', 'demo');
const prodApp = id('prod', 'applications', 'demo');

let routeParams: Record<string, string> = {};

vi.mock('react-router-dom', () => ({
  useParams: () => routeParams,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      key.replace(/{{(\w+)}}/g, (_, name: string) => String(options?.[name])),
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  TileChart: () => null,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: ({
    routeName,
    params,
    children,
  }: {
    routeName: string;
    params: Record<string, string>;
    children: ReactNode;
  }) => (
    <span data-route={routeName} data-target={decodeURIComponent(Object.values(params)[0])}>
      {children}
    </span>
  ),
  SectionBox: ({ title, children }: { title?: ReactNode; children: ReactNode }) => (
    <section aria-label={typeof title === 'string' ? title : undefined}>{children}</section>
  ),
  Table: ({ data, columns }: { data: Record<string, unknown>[]; columns: Column[] }) => (
    <table>
      <tbody>
        {data.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {columns.map((column, columnIndex) => (
              <td key={columnIndex}>
                {column.Cell
                  ? column.Cell({ row: { original: row } })
                  : String(row[column.accessorKey ?? ''] ?? '')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

vi.mock('./components/RadiusStatusLabel', () => ({
  RadiusStatusLabel: ({ status }: { status: string }) => <span>{status}</span>,
  translateRadiusStatus: (status: string) => status,
}));

vi.mock('./models/radius', () => ({
  isSameResourceId: (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase(),
  useRadiusEnvironments: () => [
    [defaultEnv, prodEnv].map(envId => ({
      id: envId,
      name: 'main',
      type: 'Applications.Core/environments',
      location: 'global',
      properties: { provisioningState: 'Succeeded', compute: { kind: 'kubernetes' } },
    })),
    null,
    false,
  ],
  useRadiusApplications: () => [
    [
      [defaultApp, defaultEnv],
      [prodApp, prodEnv],
    ].map(([appId, envId]) => ({
      id: appId,
      name: 'demo',
      type: 'Applications.Core/applications',
      location: 'global',
      properties: { environment: envId, provisioningState: 'Succeeded' },
    })),
    null,
    false,
  ],
  useRadiusResources: () => [
    [
      {
        id: id('prod', 'containers', 'web'),
        name: 'web',
        type: 'Applications.Core/containers',
        location: 'global',
        properties: {
          application: prodApp.replace('resourceGroups', 'resourcegroups'),
          provisioningState: 'Succeeded',
        },
      },
    ],
    null,
    false,
  ],
  useApplicationResources: () => [[], null, false],
}));

const targets = (routeName: string) =>
  Array.from(document.querySelectorAll(`[data-route="${routeName}"]`)).map(link =>
    link.getAttribute('data-target')
  );

afterEach(() => {
  cleanup();
  routeParams = {};
});

describe('apps and environments with the same name in different resource groups', () => {
  it('opens the application from the link, not the first one with its name', () => {
    routeParams = { applicationId: encodeURIComponent(prodApp) };
    render(<ApplicationDetailView />);

    expect(screen.getByText(prodApp)).toBeTruthy();
    expect(targets('environment-detail')).toEqual([prodEnv]);
  });

  it('opens the environment from the link, not the first one with its name', () => {
    routeParams = { environmentId: encodeURIComponent(prodEnv) };
    render(<EnvironmentDetailView />);

    expect(screen.getByText(prodEnv)).toBeTruthy();
  });

  it('links each application row to its own application and environment', () => {
    render(<Applications />);

    expect(targets('application-detail')).toEqual([defaultApp, prodApp]);
    expect(targets('environment-detail')).toEqual([defaultEnv, prodEnv]);
  });

  it("shows a resource's environment from its own application", () => {
    render(<Resources />);

    expect(targets('application-detail')).toEqual([
      prodApp.replace('resourceGroups', 'resourcegroups'),
    ]);
    expect(targets('environment-detail')).toEqual([prodEnv]);
  });

  it('counts applications per environment, not per environment name', () => {
    render(<Overview />);

    const environments = screen.getByRole('region', { name: 'Environments' });
    const rows = within(environments).getAllByRole('row');
    expect(rows).toHaveLength(2);
    rows.forEach(row => {
      expect(within(row).getAllByRole('cell')[3].textContent).toBe('1');
    });
  });
});
