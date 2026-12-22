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

/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClusterQueue, KubeClusterQueue } from '../../resources/clusterQueue';
import {
  normalizeAdmissionChecksStrategy,
  renderClusterQueueStatus,
} from '../../resources/clusterQueueFormatters';
import { AdmissionCheckClusterQueuesSection } from './RelatedResources';

const state = vi.hoisted(() => ({
  clusterQueues: [] as ClusterQueue[],
  error: null as Error | null,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ K8s: { ResourceClasses: {} } }));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const { createElement } = await vi.importActual<typeof import('react')>('react');
  return {
    EmptyContent: ({ children }: { children?: ReactNode }) => createElement('div', null, children),
    Link: ({ children }: { children?: ReactNode }) => createElement('a', null, children),
    Loader: ({ title }: { title: string }) => createElement('div', null, title),
    SectionBox: ({ title, children }: { title: string; children?: ReactNode }) =>
      createElement('section', null, createElement('h2', null, title), children),
    SimpleTable: ({
      data,
      columns,
      emptyMessage,
    }: {
      data: unknown[];
      columns: Array<{ label: string; getter: (row: unknown) => ReactNode }>;
      emptyMessage?: string;
    }) => {
      if (data.length === 0) {
        return createElement('div', null, emptyMessage);
      }

      return createElement(
        'table',
        null,
        createElement(
          'tbody',
          null,
          data.map((row, rowIndex) =>
            createElement(
              'tr',
              { key: rowIndex },
              columns.map(column => createElement('td', { key: column.label }, column.getter(row)))
            )
          )
        )
      );
    },
    StatusLabel: ({ children }: { children?: ReactNode }) => createElement('span', null, children),
  };
});

// clusterQueue.ts, localQueue.ts, and workload.ts import KubeObject from
// @kinvolk/headlamp-plugin/lib/k8s/cluster, which Vite cannot resolve in
// headlamp-plugin test (it only maps in rollupOptions.external at build time).
// Delegate directly to the real formatter helpers instead of copying their logic.
vi.mock('../../resources/clusterQueue', () => ({
  ClusterQueue: class MockClusterQueue {
    static useList() {
      return [state.clusterQueues, state.error];
    }
  },
}));
vi.mock('../../resources/localQueue', () => ({ LocalQueue: { useList: () => [[], null] } }));
vi.mock('../../resources/workload', () => ({ Workload: { useList: () => [[], null] } }));

function makeClusterQueue(overrides: Partial<KubeClusterQueue> & { name: string }): ClusterQueue {
  const { name, apiVersion = 'kueue.x-k8s.io/v1beta2', spec = {}, status = {} } = overrides;
  const conditions = status.conditions || [];
  const activeCondition = conditions.find(condition => condition.type === 'Active');

  return {
    apiVersion,
    kind: 'ClusterQueue',
    metadata: { name, creationTimestamp: '', uid: name },
    spec,
    status,
    get admissionChecksStrategy() {
      return normalizeAdmissionChecksStrategy(
        this.spec.admissionChecksStrategy,
        this.spec.admissionChecks
      );
    },
    get statusDisplay() {
      return renderClusterQueueStatus(activeCondition);
    },
  } as unknown as ClusterQueue;
}

describe('AdmissionCheckClusterQueuesSection', () => {
  beforeEach(() => {
    state.clusterQueues = [];
    state.error = null;
  });

  afterEach(cleanup);

  it('lists a v1beta1 ClusterQueue that uses spec.admissionChecks on all flavors', () => {
    state.clusterQueues = [
      makeClusterQueue({
        name: 'legacy-cq',
        apiVersion: 'kueue.x-k8s.io/v1beta1',
        spec: { admissionChecks: ['prov-req'] },
        status: { conditions: [{ type: 'Active', status: 'True' }] },
      }),
    ];

    render(<AdmissionCheckClusterQueuesSection checkName="prov-req" />);

    expect(screen.getByText('legacy-cq')).toBeTruthy();
    expect(screen.getByText('All flavors')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
  });

  it('lists a v1beta2 ClusterQueue with admissionChecksStrategy and onFlavors', () => {
    state.clusterQueues = [
      makeClusterQueue({
        name: 'v1beta2-cq',
        spec: {
          admissionChecksStrategy: {
            admissionChecks: [{ name: 'prov-req', onFlavors: ['gpu', 'spot'] }],
          },
        },
        status: { conditions: [{ type: 'Active', status: 'True' }] },
      }),
    ];

    render(<AdmissionCheckClusterQueuesSection checkName="prov-req" />);

    expect(screen.getByText('v1beta2-cq')).toBeTruthy();
    expect(screen.getByText('gpu, spot')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
  });

  it('shows the empty message when no ClusterQueue references the AdmissionCheck', () => {
    state.clusterQueues = [
      makeClusterQueue({
        name: 'other-v1beta1-cq',
        apiVersion: 'kueue.x-k8s.io/v1beta1',
        spec: { admissionChecks: ['other-check'] },
      }),
      makeClusterQueue({
        name: 'other-v1beta2-cq',
        spec: {
          admissionChecksStrategy: {
            admissionChecks: [{ name: 'another-check', onFlavors: ['gpu'] }],
          },
        },
      }),
    ];

    render(<AdmissionCheckClusterQueuesSection checkName="prov-req" />);

    expect(screen.getByText('No ClusterQueue uses this AdmissionCheck.')).toBeTruthy();
    expect(screen.queryByText('other-v1beta1-cq')).toBeNull();
    expect(screen.queryByText('other-v1beta2-cq')).toBeNull();
  });
});
