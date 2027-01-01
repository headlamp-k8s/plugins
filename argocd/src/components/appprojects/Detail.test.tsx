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

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  project: null as any,
  params: { namespace: 'argocd', name: 'route-project' },
}));

vi.mock('react-router-dom', () => ({
  useParams: () => state.params,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  DetailsGrid: (props: {
    name?: string;
    namespace?: string;
    extraInfo?: (project: unknown) => Array<{ name: string; value: string }>;
    extraSections?: (project: unknown) => Array<{ id: string; section: ReactNode }>;
  }) => {
    const info = props.extraInfo ? props.extraInfo(state.project) : [];
    const sections = props.extraSections ? props.extraSections(state.project) : [];
    return (
      <div data-name={props.name} data-namespace={props.namespace}>
        <div data-testid="extra-info">
          {info.map(item => (
            <div key={item.name}>{`${item.name}:${item.value}`}</div>
          ))}
        </div>
        <div data-testid="extra-sections">
          {sections.map(entry => (
            <section data-section-id={entry.id} key={entry.id}>
              {entry.section}
            </section>
          ))}
        </div>
      </div>
    );
  },
  NameValueTable: ({ rows }: { rows: Array<{ name: string; value: string }> }) => (
    <div>
      {rows.map(row => (
        <div key={row.name}>{`${row.name}:${row.value}`}</div>
      ))}
    </div>
  ),
  SectionBox: ({ title, children }: { title: string; children?: ReactNode }) => (
    <div>
      <h2>{title}</h2>
      {children}
    </div>
  ),
  SimpleTable: ({
    data,
    columns,
  }: {
    data: any[];
    columns: Array<{ label: string; getter: (row: any) => string }>;
  }) => (
    <table>
      <tbody>
        {data.map((row, idx) => (
          <tr key={idx}>
            {columns.map(col => (
              <td key={col.label}>{`${col.label}:${col.getter(row)}`}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}));

vi.mock('../../resources/appproject', () => ({
  ArgoAppProject: class ArgoAppProject {},
}));

import AppProjectDetail from './Detail';

describe('AppProjectDetail', () => {
  afterEach(() => {
    cleanup();
    state.project = null;
  });

  it('uses route params by default and prefers explicit props when provided', () => {
    const { container, rerender } = render(<AppProjectDetail />);
    expect((container.firstChild as HTMLElement).getAttribute('data-namespace')).toBe('argocd');
    expect((container.firstChild as HTMLElement).getAttribute('data-name')).toBe('route-project');

    rerender(<AppProjectDetail namespace="team-a" name="custom-project" />);
    expect((container.firstChild as HTMLElement).getAttribute('data-namespace')).toBe('team-a');
    expect((container.firstChild as HTMLElement).getAttribute('data-name')).toBe('custom-project');
  });

  it('renders resource whitelists, blacklists, destinations, repos, and roles', () => {
    state.project = {
      description: 'Core platform project',
      sourceRepos: ['https://github.com/example/repo.git'],
      destinations: [{ name: 'in-cluster', namespace: 'default' }, { server: 'https://prod.k8s' }],
      clusterResourceWhitelist: [{ group: '', kind: 'Namespace' }],
      clusterResourceBlacklist: [{ group: '*', kind: '' }],
      namespaceResourceWhitelist: [{ group: 'apps', kind: 'Deployment' }],
      namespaceResourceBlacklist: [{ group: '', kind: 'Secret' }],
      roles: [{ name: 'readonly', description: undefined, groups: ['team-viewers'] }],
    };

    const { container } = render(<AppProjectDetail />);

    expect(screen.getByText('Description:Core platform project')).toBeTruthy();
    expect(screen.getByText('Source Repos:1')).toBeTruthy();
    expect(screen.getByText('Destinations:2')).toBeTruthy();

    const sectionIds = Array.from(container.querySelectorAll('[data-section-id]')).map(el =>
      el.getAttribute('data-section-id')
    );
    expect(sectionIds).toEqual([
      'source-repos',
      'destinations',
      'cluster-resource-whitelist',
      'cluster-resource-blacklist',
      'namespace-resource-whitelist',
      'namespace-resource-blacklist',
      'roles',
    ]);

    expect(screen.getByRole('heading', { name: 'Cluster Resource Whitelist' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Cluster Resource Blacklist' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Namespace Resource Whitelist' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Namespace Resource Blacklist' })).toBeTruthy();

    expect(screen.getByText('Server:in-cluster')).toBeTruthy();
    expect(screen.getByText('Namespace:*')).toBeTruthy();
    expect(screen.getAllByText('Group:*').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('Kind:Deployment')).toBeTruthy();
    expect(screen.getByText('Kind:Secret')).toBeTruthy();
    expect(screen.getByText('Groups:team-viewers')).toBeTruthy();
  });

  it('omits empty sections and falls back to defaults when project lists are empty', () => {
    state.project = {
      description: '',
      sourceRepos: [],
      destinations: [],
      clusterResourceWhitelist: [],
      clusterResourceBlacklist: [],
      namespaceResourceWhitelist: [],
      namespaceResourceBlacklist: [],
      roles: [],
    };

    const { container } = render(<AppProjectDetail />);

    expect(screen.getByText('Description:-')).toBeTruthy();
    expect(screen.getByText('Source Repos:0')).toBeTruthy();
    expect(screen.getByText('Destinations:0')).toBeTruthy();
    expect(container.querySelectorAll('[data-section-id]')).toHaveLength(0);
  });
});
