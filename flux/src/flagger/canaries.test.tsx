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

import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import { ThemeProvider } from '@mui/material/styles';
import { cleanup, render, screen, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Canaries from './canaries';

interface MockCanary {
  jsonData: {
    metadata: { name: string; namespace: string; creationTimestamp: string };
    spec: {
      targetRef?: { kind?: string; name?: string; namespace?: string };
      analysis: { maxWeight: number; stepWeight: number; threshold: number; interval: string };
    };
    status?: { phase?: string };
  };
}

const mockState = vi.hoisted(() => ({
  canaries: [] as MockCanary[],
}));

const fakeCanaryResourceClass = {
  useList: () => [mockState.canaries],
};

vi.mock('@iconify/react', () => ({
  Icon: () => null,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      Deployment: {
        useList: () => [[]],
      },
    },
  },
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  DateLabel: ({ date }: { date: string }) => <span>{date}</span>,
  Link: ({
    routeName,
    params,
    children,
  }: {
    routeName: string;
    params?: Record<string, string | undefined>;
    children?: React.ReactNode;
  }) => (
    <a data-route={routeName} data-params={JSON.stringify(params)} href="#mock">
      {children}
    </a>
  ),
  Loader: ({ title }: { title: string }) => <div>{title}</div>,
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
  Table: ({
    data,
    columns,
  }: {
    data: Array<{ metadata: { name: string } }> | null;
    columns: Array<{
      header: string;
      Cell: (props: { row: { original: unknown } }) => React.ReactNode;
    }>;
  }) => (
    <table>
      <thead>
        <tr>
          {columns.map(col => (
            <th key={col.header}>{col.header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(data ?? []).map(item => (
          <tr key={item.metadata.name}>
            {columns.map(col => (
              <td key={col.header} data-column={col.header}>
                {col.Cell({ row: { original: item } })}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

vi.mock('./availabilitycheck', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useCanary: () => [{}],
}));

vi.mock('./canaryResourceClass', () => ({
  getCanaryResourceClass: () => fakeCanaryResourceClass,
}));

vi.mock('./canarystatus', () => ({
  default: ({ status }: { status: string }) => <span>{status}</span>,
}));

vi.mock('./deploymentprogress', () => ({
  DeploymentProgress: () => null,
}));

const theme = createMuiTheme({ name: 'light', base: 'light' });

function makeCanary(
  name: string,
  targetRef?: { kind?: string; name?: string; namespace?: string }
): MockCanary {
  return {
    jsonData: {
      metadata: {
        name,
        namespace: 'default',
        creationTimestamp: '2026-01-01T00:00:00Z',
      },
      spec: {
        targetRef,
        analysis: {
          maxWeight: 50,
          stepWeight: 10,
          threshold: 5,
          interval: '1m',
        },
      },
      status: { phase: 'Initialized' },
    },
  };
}

function renderCanaries() {
  return render(
    <ThemeProvider theme={theme}>
      <Canaries />
    </ThemeProvider>
  );
}

describe('Canaries target column', () => {
  beforeEach(() => {
    mockState.canaries = [];
  });

  afterEach(() => {
    cleanup();
  });

  it('renders a link when targetRef.kind and targetRef.name are present', () => {
    mockState.canaries = [makeCanary('web', { kind: 'Deployment', name: 'podinfo' })];

    renderCanaries();

    const cell = screen.getByRole('cell', { name: 'podinfo' });
    const link = within(cell).getByRole('link', { name: 'podinfo' });
    expect(link.getAttribute('data-route')).toBe('deployment');
    expect(JSON.parse(link.getAttribute('data-params') || '{}')).toEqual({
      name: 'podinfo',
      namespace: 'default',
    });
  });

  it('renders the target name without crashing when targetRef.kind is missing', () => {
    mockState.canaries = [makeCanary('web-no-kind', { name: 'podinfo' })];

    renderCanaries();

    const cell = screen.getByRole('cell', { name: 'podinfo' });
    expect(within(cell).queryByRole('link')).toBeNull();
  });

  it('renders the target name as plain text when targetRef.kind is empty', () => {
    mockState.canaries = [makeCanary('web-empty-kind', { kind: '', name: 'podinfo' })];

    renderCanaries();

    const cell = screen.getByRole('cell', { name: 'podinfo' });
    expect(within(cell).queryByRole('link')).toBeNull();
  });

  it.each([
    { label: 'targetRef is missing', targetRef: undefined },
    { label: 'targetRef.kind and targetRef.name are missing', targetRef: {} },
    { label: 'targetRef.name is missing', targetRef: { kind: 'Deployment' } },
    { label: 'targetRef.name is empty', targetRef: { kind: 'Deployment', name: '' } },
  ])('renders a dash without a link when $label', ({ targetRef }) => {
    mockState.canaries = [makeCanary('web-incomplete', targetRef)];

    renderCanaries();

    const targetCell = document.querySelector('td[data-column="Target"]');
    expect(targetCell?.textContent).toBe('-');
    expect(targetCell?.querySelector('a')).toBeNull();
  });
});
