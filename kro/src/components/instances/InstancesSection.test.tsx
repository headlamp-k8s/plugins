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

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import InstancesSection from './InstancesSection';

const mockUseInstanceClass = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  DateLabel: () => <span data-testid="date-label" />,
  EmptyContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Link: ({
    routeName,
    activeCluster,
    children,
  }: {
    routeName: string;
    activeCluster?: string;
    children: React.ReactNode;
  }) => (
    <a href={`#${routeName}`} data-route={routeName} data-cluster={activeCluster ?? ''}>
      {children}
    </a>
  ),
  Loader: () => <div data-testid="loader" />,
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
  SimpleTable: ({
    columns,
    data,
  }: {
    columns: { label: string; getter: (row: unknown) => React.ReactNode }[];
    data: unknown[];
  }) => (
    <table>
      <tbody>
        {data.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {columns.map(col => (
              <td key={col.label}>{col.getter(row)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

vi.mock('../../resources/instance', () => ({
  useInstanceClass: (...args: unknown[]) => mockUseInstanceClass(...args),
}));

vi.mock('../resourcegraphdefinitions/common', () => ({
  KroStateLabel: ({ state }: { state?: string }) => <span>{state ?? '-'}</span>,
}));

describe('InstancesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes instance.cluster as activeCluster for namespaced and cluster-scoped links', () => {
    const instances = [
      {
        cluster: 'cluster-alpha',
        metadata: {
          name: 'app-one',
          namespace: 'team-a',
          creationTimestamp: '2026-01-01T00:00:00Z',
        },
        jsonData: { status: { state: 'ACTIVE', conditions: [{ type: 'Ready', status: 'True' }] } },
      },
      {
        cluster: 'cluster-beta',
        metadata: { name: 'global-app', creationTimestamp: '2026-01-01T00:00:00Z' },
        jsonData: { status: { state: 'ACTIVE', conditions: [{ type: 'Ready', status: 'True' }] } },
      },
    ];

    mockUseInstanceClass.mockReturnValue({
      isLoading: false,
      error: null,
      instanceClass: {
        kind: 'WebApp',
        useList: () => [instances, null],
      },
    });

    const rgd = {
      generatedKind: 'WebApp',
      getName: () => 'webapp-rgd',
    } as never;

    render(<InstancesSection rgd={rgd} />);

    const namespacedLink = screen.getByText('app-one').closest('a');
    expect(namespacedLink?.getAttribute('data-cluster')).toBe('cluster-alpha');

    const clusterScopedLink = screen.getByText('global-app').closest('a');
    expect(clusterScopedLink?.getAttribute('data-cluster')).toBe('cluster-beta');
  });
});
