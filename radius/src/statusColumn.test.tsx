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

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Applications from './applications';
import Environments from './environments';
import Resources from './resources';

interface Column {
  header: string;
  accessorKey?: string;
  accessorFn?: (row: Record<string, unknown>) => unknown;
  Cell?: (props: { row: { original: Record<string, unknown> } }) => ReactNode;
}

let tableProps: { data: Record<string, unknown>[]; columns: Column[] } | undefined;

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  SectionBox: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Table: (props: { data: Record<string, unknown>[]; columns: Column[] }) => {
    tableProps = props;
    return null;
  },
}));

vi.mock('./components/RadiusStatusLabel', () => ({
  RadiusStatusLabel: ({ status }: { status: string }) => <span>label:{status}</span>,
}));

const id = (type: string, name: string) =>
  `/planes/radius/local/resourceGroups/default/providers/Applications.Core/${type}/${name}`;

vi.mock('./models/radius', () => ({
  useRadiusApplications: () => [
    [
      {
        id: id('applications', 'frontend'),
        name: 'frontend',
        type: 'Applications.Core/applications',
        location: 'global',
        properties: { environment: id('environments', 'default'), provisioningState: 'Failed' },
      },
    ],
    null,
    false,
  ],
  useRadiusEnvironments: () => [
    [
      {
        id: id('environments', 'default'),
        name: 'default',
        type: 'Applications.Core/environments',
        location: 'global',
        properties: { provisioningState: 'Failed' },
      },
    ],
    null,
    false,
  ],
  useRadiusResources: () => [
    [
      {
        id: id('containers', 'web'),
        name: 'web',
        type: 'Applications.Core/containers',
        location: 'global',
        properties: { application: id('applications', 'frontend'), provisioningState: 'Failed' },
      },
    ],
    null,
    false,
  ],
}));

afterEach(() => {
  cleanup();
  tableProps = undefined;
});

describe.each([
  ['Applications', <Applications />, 'Provisioning State'],
  ['Environments', <Environments />, 'Provisioning State'],
  ['Resources', <Resources />, 'Status'],
] as [string, ReactElement, string][])('%s list', (_, list, header) => {
  it(`sorts and searches the ${header} column by the state text`, () => {
    render(list);

    const column = tableProps?.columns.find(item => item.header === header);
    const row = tableProps?.data[0] ?? {};
    const value = column?.accessorFn ? column.accessorFn(row) : row[column?.accessorKey ?? ''];

    expect(value).toBe('Failed');
  });

  it(`shows the ${header} column as a status label`, () => {
    render(list);

    const column = tableProps?.columns.find(item => item.header === header);
    render(<>{column?.Cell?.({ row: { original: tableProps?.data[0] ?? {} } })}</>);

    expect(screen.getByText('label:Failed')).toBeTruthy();
  });
});
