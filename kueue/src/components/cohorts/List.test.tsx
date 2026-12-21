/*
 * Copyright 2026 The Kubernetes Authors.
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

import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import CohortList from './List';

const state = vi.hoisted(() => ({
  cohorts: [
    { cluster: 'east', metadata: { name: 'shared' }, spec: { parentName: 'root' } },
    { cluster: 'west', metadata: { name: 'shared' }, spec: { parentName: 'root' } },
    { cluster: 'east', metadata: { name: 'child' }, spec: { parentName: 'shared' } },
  ],
  queues: [
    { cluster: 'east', spec: { cohortName: 'shared' } },
    { cluster: 'west', spec: { cohortName: 'shared' } },
    { cluster: 'west', spec: { cohortName: 'shared' } },
  ],
  parentLink: vi.fn(),
}));

type Row = (typeof state.cohorts)[number];
type Column =
  | string
  | { id: string; render?: (row: Row) => ReactNode; getValue?: (row: Row) => ReactNode };

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  ResourceListView: ({ columns }: { columns: Column[] }) => (
    <>
      {state.cohorts.map(row => (
        <div
          key={`${row.cluster}/${row.metadata.name}`}
          data-testid={`${row.cluster}/${row.metadata.name}`}
        >
          {columns.flatMap(column =>
            typeof column !== 'string' &&
            ['clusterQueues', 'childCohorts', 'parentCohort'].includes(column.id)
              ? [
                  <span key={column.id} data-testid={column.id}>
                    {column.render ? column.render(row) : column.getValue?.(row)}
                  </span>,
                ]
              : []
          )}
        </div>
      ))}
    </>
  ),
}));
vi.mock('../../resources/cohort', () => ({ Cohort: { useList: () => [state.cohorts, null] } }));
vi.mock('../../resources/clusterQueue', () => ({
  ClusterQueue: { useList: () => [state.queues, null] },
}));
vi.mock('../common/KueueAdminResourceAccess', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('../common/KueueResourceLinks', () => ({
  renderParentCohortLink: (name: string, cluster: string) => {
    state.parentLink(name, cluster);
    return name;
  },
}));

describe('CohortList', () => {
  it('counts relationships and links parent Cohorts in the row cluster', () => {
    render(<CohortList />);

    const east = within(screen.getByTestId('east/shared'));
    const west = within(screen.getByTestId('west/shared'));
    expect(east.getByTestId('clusterQueues').textContent).toBe('1');
    expect(west.getByTestId('clusterQueues').textContent).toBe('2');
    expect(east.getByTestId('childCohorts').textContent).toBe('1');
    expect(west.getByTestId('childCohorts').textContent).toBe('0');
    expect(state.parentLink).toHaveBeenCalledWith('root', 'east');
    expect(state.parentLink).toHaveBeenCalledWith('root', 'west');
  });
});
