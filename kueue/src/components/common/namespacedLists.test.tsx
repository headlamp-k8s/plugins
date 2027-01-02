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

/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LocalQueueList from '../localqueues/List';
import KueueOverview from '../overview/Overview';
import WorkloadList from '../workloads/List';

/** Refuses every cluster-wide check, like a user bound to a Role in one namespace. */
const denied = vi.hoisted(() => ({
  getAuthorization: async () => ({ status: { allowed: false } }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/ApiProxy', () => ({ clusterRequest: async () => ({}) }));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ K8s: { useCluster: () => 'first' } }));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Loader: ({ title }: any) => <div>{title}</div>,
  SectionBox: ({ title, children }: any) => (
    <section>
      {title}
      {children}
    </section>
  ),
  EmptyContent: ({ children }: any) => <div>{children}</div>,
}));
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  ResourceListView: ({ title }: any) => <div>{`List: ${title}`}</div>,
}));
vi.mock('./KueueResourceLinks', () => ({ renderCohortLink: () => null }));
vi.mock('../../resources/workload', () => ({ Workload: { ...denied, isNamespaced: true } }));
vi.mock('../../resources/localQueue', () => ({ LocalQueue: { ...denied, isNamespaced: true } }));
vi.mock('../../resources/clusterQueue', () => ({
  ClusterQueue: { ...denied, isNamespaced: false, kind: 'ClusterQueue' },
}));

describe('Lists for a user without cluster-wide access', () => {
  afterEach(cleanup);

  it('shows the Workloads list', async () => {
    render(<WorkloadList />);
    expect(await screen.findByText('List: Kueue Workloads')).toBeTruthy();
  });

  it('shows the LocalQueues list', async () => {
    render(<LocalQueueList />);
    expect(await screen.findByText('List: Kueue LocalQueues')).toBeTruthy();
  });

  it('shows the Workloads on the overview but still guards the ClusterQueues', async () => {
    render(<KueueOverview />);
    expect(await screen.findByText('List: Blocked Workloads')).toBeTruthy();
    expect(await screen.findByText(/not authorized to list this page/)).toBeTruthy();
    expect(screen.queryByText('List: ClusterQueues')).toBeNull();
  });
});
