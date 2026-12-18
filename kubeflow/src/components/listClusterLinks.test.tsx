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

import { cleanup, render } from '@testing-library/react';
import type React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KatibExperimentsList } from './katib/KatibExperimentsList';
import { KatibSuggestionsList } from './katib/KatibSuggestionsList';
import { KatibTrialsList } from './katib/KatibTrialsList';
import { PipelineExperimentsList } from './pipelines/PipelineExperimentsList';
import { PipelineRecurringRunsList } from './pipelines/PipelineRecurringRunsList';
import { PipelineRunsList } from './pipelines/PipelineRunsList';
import { PipelinesList } from './pipelines/PipelinesList';
import { PipelineVersionsList } from './pipelines/PipelineVersionsList';

/** The props of Headlamp's `Link` that the test renders into the DOM. */
type LinkProps = {
  routeName: string;
  params: { namespace: string; name: string };
  activeCluster?: string;
  children?: React.ReactNode;
};

/** A column as the list hands it to Headlamp's ResourceListView. */
type Column = string | { render?: (item: unknown) => React.ReactNode };

const state = vi.hoisted(() => ({ rows: [] as unknown[], versions: [] as unknown[] }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  DateLabel: () => null,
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

vi.mock('./common/SectionPage', () => ({
  SectionPage: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));
vi.mock('./common/KubeflowStatusBadge', () => ({ KubeflowStatusBadge: () => null }));
vi.mock('./common/PipelineStatusBadge', () => ({ PipelineStatusBadge: () => null }));
vi.mock('./common/KubeflowLogsViewer', () => ({
  launchKatibTrialLogs: vi.fn(),
  launchPipelineRunLogs: vi.fn(),
}));

vi.mock('../resources/katibExperiment', () => ({ KatibExperimentClass: {} }));
vi.mock('../resources/katibTrial', () => ({ KatibTrialClass: {} }));
vi.mock('../resources/katibSuggestion', () => ({ KatibSuggestionClass: {} }));
vi.mock('../resources/pipeline', () => ({ PipelineClass: {} }));
vi.mock('../resources/pipelineRun', () => ({ PipelineRunClass: { useList: () => [[]] } }));
vi.mock('../resources/pipelineExperiment', () => ({ PipelineExperimentClass: {} }));
vi.mock('../resources/pipelineRecurringRun', () => ({ PipelineRecurringRunClass: {} }));
vi.mock('../resources/pipelineVersion', () => ({
  PipelineVersionClass: { useList: () => [state.versions] },
}));

afterEach(cleanup);

const CLUSTERS = ['cluster-a', 'cluster-b'];

/** One row per cluster, each with the same names and every optional reference set. */
function rows() {
  return CLUSTERS.map(cluster => ({
    cluster,
    metadata: { name: 'item', namespace: 'kubeflow', creationTimestamp: '2026-01-01T00:00:00Z' },
    spec: {},
    status: {},
    ownerExperiment: 'exp',
    pipelineName: 'pipe',
    pipelineVersionName: 'pipe-v1',
    experimentName: 'exp',
  }));
}

/** Renders the list with a row from each cluster and returns the links by their row's cluster. */
function renderLinks(List: () => React.ReactElement) {
  state.rows = rows();
  const { container } = render(<List />);
  const byCluster: Record<string, { route: string; name: string; cluster: string }[]> = {};
  for (const rowEl of Array.from(container.querySelectorAll('[data-row-cluster]'))) {
    const rowCluster = rowEl.getAttribute('data-row-cluster') as string;
    byCluster[rowCluster] = Array.from(rowEl.querySelectorAll('a')).map(a => ({
      route: a.getAttribute('data-route') as string,
      name: a.getAttribute('data-name') as string,
      cluster: a.getAttribute('data-cluster') as string,
    }));
  }
  return byCluster;
}

describe.each([
  ['KatibExperimentsList', KatibExperimentsList, 1],
  ['KatibTrialsList', KatibTrialsList, 2],
  ['KatibSuggestionsList', KatibSuggestionsList, 1],
  ['PipelineExperimentsList', PipelineExperimentsList, 1],
  ['PipelineRunsList', PipelineRunsList, 4],
  ['PipelineRecurringRunsList', PipelineRecurringRunsList, 4],
  ['PipelineVersionsList', PipelineVersionsList, 2],
] as const)('%s', (_name, List, linksPerRow) => {
  it('opens every link in the cluster the row comes from', () => {
    const links = renderLinks(List);

    for (const cluster of CLUSTERS) {
      expect(links[cluster]).toHaveLength(linksPerRow);
      for (const link of links[cluster]) {
        expect(link.cluster).toBe(cluster);
      }
    }
  });
});

describe('PipelinesList', () => {
  it('opens the name and the latest version link in the cluster the row comes from', () => {
    // Both clusters have a Pipeline and a PipelineVersion with the same names, but the
    // newest version differs per cluster.
    state.versions = [
      {
        cluster: 'cluster-a',
        pipelineName: 'pipe',
        metadata: {
          name: 'a-v1',
          namespace: 'kubeflow',
          creationTimestamp: '2026-01-01T00:00:00Z',
        },
      },
      {
        cluster: 'cluster-b',
        pipelineName: 'pipe',
        metadata: {
          name: 'b-v1',
          namespace: 'kubeflow',
          creationTimestamp: '2026-01-02T00:00:00Z',
        },
      },
    ];
    state.rows = CLUSTERS.map(cluster => ({
      cluster,
      metadata: { name: 'pipe', namespace: 'kubeflow' },
      spec: {},
      status: {},
    }));
    const { container } = render(<PipelinesList />);

    for (const cluster of CLUSTERS) {
      const row = container.querySelector(`[data-row-cluster="${cluster}"]`) as HTMLElement;
      const links = Array.from(row.querySelectorAll('a'));
      expect(links.map(a => a.getAttribute('data-name'))).toEqual([
        'pipe',
        cluster === 'cluster-a' ? 'a-v1' : 'b-v1',
      ]);
      expect(links.map(a => a.getAttribute('data-cluster'))).toEqual([cluster, cluster]);
    }
  });

  it('shows no latest version link for a pipeline that has none in its own cluster', () => {
    state.versions = [
      {
        cluster: 'cluster-a',
        pipelineName: 'pipe',
        metadata: {
          name: 'a-v1',
          namespace: 'kubeflow',
          creationTimestamp: '2026-01-01T00:00:00Z',
        },
      },
    ];
    state.rows = [
      {
        cluster: 'cluster-b',
        metadata: { name: 'pipe', namespace: 'kubeflow' },
        spec: {},
        status: {},
      },
    ];
    const { container } = render(<PipelinesList />);

    const links = Array.from(container.querySelectorAll('a'));
    expect(links.map(a => a.getAttribute('data-name'))).toEqual(['pipe']);
    expect(links[0].getAttribute('data-cluster')).toBe('cluster-b');
  });
});
