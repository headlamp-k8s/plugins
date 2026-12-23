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

import { cleanup, render } from '@testing-library/react';
import type React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** The props of Headlamp's `Link` that the test renders into the DOM. */
type LinkProps = {
  routeName: string;
  params: { name: string };
  activeCluster?: string;
  children?: React.ReactNode;
};

/** A column as the list hands it to Headlamp's ResourceListView. */
type Column = string | { id: string; render?: (item: unknown) => React.ReactNode };

const state = vi.hoisted(() => ({ rows: [] as unknown[] }));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  ActionButton: () => null,
  AuthVisible: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  Link: ({ routeName, params, activeCluster, children }: LinkProps) => (
    <a
      data-route={routeName}
      data-name={params.name}
      data-cluster={activeCluster ?? 'NONE'}
      href="#test"
    >
      {children}
    </a>
  ),
  StatusLabel: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
  // Render every custom column of every row, the way the list view would, and mark which
  // cluster each row comes from.
  ResourceListView: ({ columns }: { columns: Column[] }) => (
    <>
      {state.rows.map((row, rowIndex) => (
        <div key={rowIndex} data-row-cluster={(row as { cluster: string }).cluster}>
          {columns.map((column, colIndex) =>
            typeof column === 'string' ? null : <span key={colIndex}>{column.render?.(row)}</span>
          )}
        </div>
      ))}
    </>
  ),
}));

vi.mock('../../api/argoClient', () => ({
  refreshApplication: vi.fn(),
  syncApplication: vi.fn(),
}));
vi.mock('../../hooks/useArgoOperation', () => ({
  useArgoOperationMap: () => ({ execute: vi.fn(), isLoading: () => false }),
}));
vi.mock('../../resources/application', () => ({ ArgoApplication: {} }));

import ApplicationList from './List';

afterEach(cleanup);

const CLUSTERS = ['cluster-a', 'cluster-b'];

/** An Application as a multi-cluster list returns it, tagged with its cluster. */
function application(cluster: string, destination: Record<string, string>) {
  return {
    cluster,
    metadata: { name: 'guestbook', namespace: 'argocd-b' },
    spec: { destination },
    destinationNamespace: 'guestbook-b',
    isMultiSource: false,
    sources: [],
    repoURL: '',
    targetRevision: 'HEAD',
    syncStatus: 'Synced',
    healthStatus: 'Healthy',
  };
}

/** Renders the list and returns the links of each row, keyed by the row's cluster. */
function renderLinks() {
  const { container } = render(<ApplicationList />);
  const byCluster: Record<string, { route: string; name: string; cluster: string }[]> = {};
  for (const rowEl of Array.from(container.querySelectorAll('[data-row-cluster]'))) {
    byCluster[rowEl.getAttribute('data-row-cluster') as string] = Array.from(
      rowEl.querySelectorAll('a')
    ).map(a => ({
      route: a.getAttribute('data-route') as string,
      name: a.getAttribute('data-name') as string,
      cluster: a.getAttribute('data-cluster') as string,
    }));
  }
  return byCluster;
}

describe('ApplicationList Namespaces column', () => {
  it('opens the app and the destination namespace in the cluster the row comes from', () => {
    state.rows = CLUSTERS.map(cluster =>
      application(cluster, { server: 'https://kubernetes.default.svc' })
    );

    const links = renderLinks();

    for (const cluster of CLUSTERS) {
      expect(links[cluster]).toEqual([
        { route: 'namespace', name: 'argocd-b', cluster },
        { route: 'namespace', name: 'guestbook-b', cluster },
      ]);
    }
  });

  it('links only the app namespace when the destination is another cluster', () => {
    state.rows = CLUSTERS.map(cluster =>
      application(cluster, { name: 'remote', server: 'https://remote.example.com' })
    );

    const links = renderLinks();

    for (const cluster of CLUSTERS) {
      expect(links[cluster]).toEqual([{ route: 'namespace', name: 'argocd-b', cluster }]);
    }
  });
});
