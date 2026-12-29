/*
 * Copyright 2026 The Kubernetes Authors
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

import './index';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { ComponentType } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

interface Entry {
  name: string;
  parent?: string;
}

const host = vi.hoisted(() => ({
  cluster: 'lab',
  sections: undefined as (
    resource: { kind: string } | null,
    sections: { id: string }[]
  ) => { id: string }[],
  request: vi.fn(),
  filter: undefined as (entry: Entry) => Entry | null,
  routes: new Map<string, ComponentType>(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request: host.request },
  Router: { createRouteURL: () => '/c/' + host.cluster + '/chaos-mesh/experiments' },
  Utils: { getClusterPrefixedPath: () => '/c/:cluster' },
  K8s: {
    cluster: { KubeObject: class {} },
    useCluster: () => host.cluster,
    useSelectedClusters: () => [host.cluster],
  },
  registerSidebarEntry: vi.fn(),
  DefaultDetailsViewSection: { METADATA: 'METADATA' },
  registerDetailsViewSectionsProcessor: (processor: typeof host.sections) => {
    host.sections = processor;
  },
  registerSidebarEntryFilter: (filter: typeof host.filter) => {
    host.filter = filter;
  },
  registerRoute: ({ path, component }: { path: string; component: ComponentType }) =>
    host.routes.set(path, component),
  useTranslation: () => ({ ready: true, t: (key: string) => key }),
}));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Loader: () => <div role="progressbar" />,
  EmptyContent: 'div',
  DetailsGrid: ({
    noDefaultActions,
    resourceType,
  }: {
    noDefaultActions: boolean;
    resourceType: { kind: string };
  }) => (
    <div>
      {resourceType.kind} {noDefaultActions ? 'read only' : 'editable'}
    </div>
  ),
}));
vi.mock('react-router-dom', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useParams: () => ({ namespace: 'shop', name: 'delay' }),
}));

afterEach(cleanup);

it('gates sidebar and direct links on the active cluster and the exact kind', async () => {
  const root = { name: 'chaos-mesh' };
  const child = { name: 'chaos-mesh-experiments', parent: root.name };
  expect(host.filter({ name: 'pods' })).toEqual({ name: 'pods' });
  expect(host.filter(root)).toBeNull();
  expect(host.filter(child)).toBeNull();

  host.request.mockResolvedValueOnce({
    resources: [{ name: 'networkchaos', kind: 'NetworkChaos', namespaced: true }],
  });
  const Network = host.routes.get('/chaos-mesh/experiments/networkchaos/:namespace/:name');
  const Pod = host.routes.get('/chaos-mesh/experiments/podchaos/:namespace/:name');
  const view = render(
    <>
      <Network />
      <Pod />
    </>
  );
  await screen.findByText('NetworkChaos read only');
  await waitFor(() => expect(host.filter(root)).toBe(root));
  expect(host.filter(child)).toBe(child);
  expect(screen.queryByText(/PodChaos read only/)).toBeNull();
  expect(host.request).toHaveBeenCalledTimes(1);

  host.cluster = 'vanilla';
  host.request.mockRejectedValueOnce({ status: 404 });
  view.rerender(<Network />);
  expect(host.filter(root)).toBeNull();
  await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
  expect(screen.queryByText('NetworkChaos read only')).toBeNull();
  expect(host.filter(child)).toBeNull();
});

it('discovers a cluster group from the sidebar alone and hides it on a switch', async () => {
  const root = { name: 'chaos-mesh' };
  host.cluster = 'empty+installed';
  host.request
    .mockClear()
    .mockRejectedValueOnce({ status: 404 })
    .mockResolvedValueOnce({
      resources: [{ name: 'podchaos', kind: 'PodChaos', namespaced: true }],
    });
  expect(host.filter({ name: 'nodes' })).toEqual({ name: 'nodes' });
  expect(host.request).not.toHaveBeenCalled();
  expect(host.filter(root)).toBeNull();
  await waitFor(() => expect(host.filter(root)).toBe(root));
  host.cluster = 'empty';
  expect(host.filter(root)).toBeNull();
  expect(host.request.mock.calls.map(call => call[1].cluster)).toEqual(['empty', 'installed']);
});

it.each(['Pod', 'Deployment', 'StatefulSet', 'Namespace'])(
  'places related experiments after metadata for %s without disturbing other sections',
  kind => {
    const original = [{ id: 'METADATA' }, { id: 'EVENTS' }];
    const sections = host.sections({ kind }, original);
    expect(sections.map(section => section.id)).toEqual([
      'METADATA',
      'chaos-mesh-workload-experiments',
      'EVENTS',
    ]);
    expect(original).toHaveLength(2);
  }
);

it('leaves unrelated resources and loading views alone', () => {
  const sections = [{ id: 'LOADING' }];
  expect(host.sections(null, sections)).toBe(sections);
  expect(host.sections({ kind: 'Service' }, sections)).toBe(sections);
});
