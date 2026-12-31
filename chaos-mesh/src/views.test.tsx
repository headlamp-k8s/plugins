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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { cleanup, render, screen } from '@testing-library/react';
import { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ExperimentDetail } from './ExperimentDetail';
import { ExperimentList } from './ExperimentList';
import { Experiment, kinds } from './experiments';
import { resources } from './resources';
import { WorkloadExperiments } from './WorkloadExperiments';

const host = vi.hoisted(() => ({
  ready: true,
  discovery: { installed: true, loading: false, unavailable: [] as string[] },
  link: vi.fn(),
  cached: undefined as Experiment | undefined,
  list: vi.fn(),
  events: vi.fn(),
  pods: vi.fn(),
  sets: vi.fn(),
  nodes: vi.fn(),
}));

vi.mock('./discovery', () => ({
  apiVersion: 'chaos-mesh.org/v1alpha1',
  useDiscovery: () => ({
    ...host.discovery,
    clustersFor: () => (host.discovery.installed ? ['lab'] : []),
  }),
}));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    useCluster: () => 'lab',
    useSelectedClusters: () => ['lab'],
    event: { default: { useList: host.events } },
    cluster: {
      KubeObject: class {
        constructor(public jsonData: Experiment, public cluster: string) {}
        static useList(options: unknown) {
          return host.list(this, options);
        }
        get metadata() {
          return this.jsonData.metadata;
        }
        get kind() {
          return this.jsonData.kind;
        }
      },
    },
    ResourceClasses: {
      Pod: { useList: host.pods },
      ReplicaSet: { useList: host.sets },
      Node: { useList: host.nodes },
    },
  },
  useTranslation: () => ({ ready: host.ready, t: (key: string) => key }),
}));
vi.mock('react-redux', () => ({ useSelector: () => new Set(['shop']) }));
vi.mock('react-router-dom', () => ({ useParams: () => ({ namespace: 'shop', name: 'trial' }) }));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: host.link,
  EmptyContent: 'div',
  Loader: () => <div role="progressbar" />,
  SectionBox: ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
      {title}
      {children}
    </section>
  ),
  StatusLabel: 'span',
  SectionFilterHeader: () => null,
  ResourceListView: ({ data }: { data: unknown[] | null }) => (
    <div>{data === null ? 'Loading' : data.length + ' rows'}</div>
  ),
  SimpleTable: ({
    data,
    emptyMessage,
  }: {
    data: { match?: string; id?: string; name?: ReactNode }[] | null;
    emptyMessage?: string;
  }) => (
    <div>
      {data === null
        ? 'Loading'
        : data.length
        ? data.map(row => row.match || row.id || row.name)
        : emptyMessage}
    </div>
  ),
  DetailsGrid: ({
    extraInfo,
    extraSections,
  }: {
    extraInfo: (item: unknown) => { name: string; value: ReactNode; hide?: boolean }[];
    extraSections: (item: unknown) => { id: string; section: ReactNode }[];
  }) => {
    // The same API cache is shared with the generic CRD viewer. No plugin getters.
    const item = {
      jsonData: host.cached,
      metadata: host.cached.metadata,
      kind: host.cached.kind,
      cluster: 'lab',
    };
    return (
      <>
        {extraInfo(item)
          .filter(row => !row.hide)
          .map(row => (
            <div key={row.name}>
              {row.name}
              {row.value}
            </div>
          ))}
        {extraSections(item).map(row => (
          <div key={row.id}>{row.section}</div>
        ))}
      </>
    );
  },
}));
const trial = {
  kind: 'PodChaos',
  metadata: { name: 'trial', namespace: 'shop', uid: 'uid-1' },
  spec: { selector: {} },
};
const empty = { items: [], isLoading: false, isFetching: false };
const pending = { items: null, isLoading: false, isFetching: true };
const pod = {
  kind: 'Pod',
  metadata: {
    name: 'cart',
    namespace: 'shop',
    uid: 'cart-1',
    creationTimestamp: '2026-01-01T00:00:00Z',
  },
  spec: { nodeName: 'node-1' },
};
const workload = (resource = pod) => (
  <WorkloadExperiments resource={new K8s.cluster.KubeObject(resource, 'lab')} />
);

beforeEach(() => {
  host.ready = true;
  host.link.mockClear().mockReturnValue(null);
  host.discovery = { installed: true, loading: false, unavailable: [] };
  for (const fn of [host.pods, host.sets, host.nodes, host.events, host.list])
    fn.mockReset().mockReturnValue(empty);
});
afterEach(cleanup);

it('waits for translations and pending snapshots before showing an empty list', () => {
  host.ready = false;
  const view = render(<ExperimentList />);
  expect(screen.queryByText('0 rows')).toBeNull();
  host.ready = true;
  host.list.mockReturnValueOnce(pending);
  view.rerender(<ExperimentList />);
  expect(screen.getByText('Loading')).toBeTruthy();
  host.list.mockReturnValueOnce({ ...pending, items: [], hasCompleteSnapshot: false });
  view.rerender(<ExperimentList />);
  expect(screen.getByText('Loading')).toBeTruthy();
  view.rerender(<ExperimentList />);
  expect(screen.getByText('0 rows')).toBeTruthy();
});

it('waits for a served kind on direct visits and keeps partially discovered lists', () => {
  host.discovery = { installed: false, loading: true, unavailable: [] };
  const view = render(<ExperimentList />);
  expect(screen.getByRole('progressbar')).toBeTruthy();
  host.discovery = { installed: false, loading: false, unavailable: ['denied'] };
  view.rerender(<ExperimentList />);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText('0 rows')).toBeNull();
  host.discovery.installed = true;
  view.rerender(<ExperimentList />);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.getByText('0 rows')).toBeTruthy();
});

it('reads a cached generic experiment, including its records and UID-scoped events', () => {
  host.cached = {
    ...trial,
    status: { experiment: { containerRecords: [{ id: 'shop/cart', phase: 'Injected' }] } },
  };
  render(<ExperimentDetail Resource={resources.find(r => r.kind === 'PodChaos')} />);
  expect(screen.getByText('shop/cart')).toBeTruthy();
  expect(host.events).toHaveBeenCalledWith({
    cluster: 'lab',
    namespace: 'shop',
    fieldSelector: 'involvedObject.uid=uid-1',
  });
});

it('links a workflow run to its reported entry node in the same cluster', () => {
  host.cached = {
    ...trial,
    kind: 'Workflow',
    spec: { entry: 'start' },
    status: { entryNode: 'start-abc' },
  };
  render(<ExperimentDetail Resource={resources.find(r => r.kind === 'Workflow')} />);
  expect(host.link.mock.calls[0]?.[0]).toMatchObject({
    routeName: 'customresource',
    activeCluster: 'lab',
    params: { crd: 'workflownodes.chaos-mesh.org', namespace: 'shop', crName: 'start-abc' },
  });
});

it('renders an embedded workflow and its entry deadline on a schedule', () => {
  host.cached = {
    ...trial,
    kind: 'Schedule',
    spec: {
      schedule: '0 2 * * *',
      type: 'Workflow',
      workflow: {
        entry: 'start',
        templates: [{ name: 'start', templateType: 'Suspend', deadline: '1m' }],
      },
    },
  };
  render(<ExperimentDetail Resource={resources.find(r => r.kind === 'Schedule')} />);
  expect(screen.getByText('Entry templatestart')).toBeTruthy();
  expect(screen.getByText('Deadline1m')).toBeTruthy();
  expect(screen.getByText('Workflow templates')).toBeTruthy();
});

it('shares all discovered kinds across the list and workload views', () => {
  render(<ExperimentList />);
  expect(host.list.mock.calls.map(([r]) => r.kind)).toEqual(Object.values(kinds));
  expect(host.list.mock.calls.every(([, options]) => options.namespace[0] === 'shop')).toBe(true);
});

it('reads nodes only when a local selector needs their labels and warns on missing access', () => {
  const item = {
    jsonData: { ...trial, spec: { selector: { nodeSelectors: { zone: 'east' } } } },
    cluster: 'lab',
  };
  const view = render(workload());
  expect(host.nodes).toHaveBeenLastCalledWith({ clusters: [] });
  host.list.mockImplementation(r => (r.kind === 'PodChaos' ? { items: [item] } : empty));
  host.nodes.mockReturnValue(pending);
  view.rerender(workload());
  expect(host.nodes).toHaveBeenLastCalledWith({ clusters: ['lab'] });
  expect(screen.getByText('Loading')).toBeTruthy();
  host.nodes.mockReturnValue({ isError: true, items: [] });
  view.rerender(workload());
  expect(screen.getByText(/node labels/)).toBeTruthy();
  host.nodes.mockReturnValue({
    items: [{ metadata: { name: 'node-1', labels: { zone: 'east' } } }],
  });
  view.rerender(workload());
  expect(screen.getByText('Selector match')).toBeTruthy();
});

it('skips the node watch when the namespace field excludes the workload', () => {
  const selector = {
    nodeSelectors: { zone: 'east' },
    fieldSelectors: { 'metadata.namespace': 'other' },
  };
  host.list.mockReturnValueOnce({
    items: [{ jsonData: { ...trial, spec: { selector } }, cluster: 'lab' }],
  });
  host.nodes.mockReturnValue({ isError: true, items: [] });
  render(workload());
  expect(host.nodes).toHaveBeenCalledWith({ clusters: [] });
  expect(screen.queryByText(/node labels/)).toBeNull();
});

it('keeps partial rows and flags failed watches instead of assuming a complete list', () => {
  host.list.mockReturnValueOnce({
    items: [{ jsonData: trial, cluster: 'lab' }],
    watchErrors: [{ status: 403 }],
  });
  render(<ExperimentList />);
  expect(screen.getByText('1 rows')).toBeTruthy();
  expect(screen.getByText(/out of date/)).toBeTruthy();
});

it('waits for pod ownership before ruling out a recorded target', () => {
  const controller = { ...pod, kind: 'Deployment' };
  host.list.mockReturnValueOnce({
    items: [
      {
        jsonData: { ...trial, spec: { selector: { pods: { shop: ['cart-0'] } } } },
        cluster: 'lab',
      },
    ],
  });
  host.sets.mockReturnValue(pending);
  render(workload(controller));
  expect(screen.getByText('Loading')).toBeTruthy();
  expect(screen.queryByText('No matching experiments.')).toBeNull();
});
