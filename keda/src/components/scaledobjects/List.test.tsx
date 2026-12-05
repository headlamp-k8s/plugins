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

import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScaledObjectsList } from './List';

/** The props of Headlamp's `Link` that the test records. */
type LinkProps = {
  routeName: string;
  params: Record<string, string>;
  activeCluster?: string;
};

/** A column as the list hands it to Headlamp's ResourceListView. */
type Column =
  | string
  | {
      id?: string;
      getValue?: ((item: unknown) => React.ReactNode) | null;
      render?: (item: unknown) => React.ReactNode;
    };

const links = vi.hoisted(() => [] as LinkProps[]);
const rows = vi.hoisted(() => [] as unknown[]);

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: ({
    routeName,
    params,
    activeCluster,
    children,
  }: LinkProps & { children?: React.ReactNode }) => {
    links.push({ routeName, params, activeCluster });
    return <>{children}</>;
  },
  // Render every custom column for every row, the way the list view would.
  ResourceListView: ({ columns }: { columns: Column[] }) => (
    <>
      {rows.map((row, rowIndex) =>
        columns.map((column, colIndex) =>
          typeof column === 'string' ? null : (
            <span key={`${rowIndex}-${colIndex}`} data-testid={column.id}>
              {column.render ? column.render(row) : column.getValue?.(row)}
            </span>
          )
        )
      )}
    </>
  ),
}));

vi.mock('../../resources/scaledobject', () => ({ ScaledObject: {} }));
vi.mock('../common/CommonComponents', () => ({
  KedaInstallCheck: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

/** A ScaledObject as a multi-cluster list returns it, tagged with its cluster. */
function scaledObject(cluster: string) {
  return {
    cluster,
    metadata: { name: 'web', namespace: 'default' },
    scaleTargetKind: 'Deployment',
    scaleTargetName: 'web',
    spec: {},
    status: {},
  };
}

describe('ScaledObjectsList', () => {
  beforeEach(() => {
    links.length = 0;
    rows.length = 0;
  });

  it('links the scale target to the cluster each row comes from', () => {
    rows.push(scaledObject('cluster-a'), scaledObject('cluster-b'));

    render(<ScaledObjectsList />);

    const targets = links.filter(link => link.routeName === 'Deployment');
    expect(targets.map(link => link.activeCluster)).toEqual(['cluster-a', 'cluster-b']);
  });

  it('renders "-" instead of "undefined" when status conditions are missing', () => {
    rows.push(scaledObject('cluster-a'));

    render(<ScaledObjectsList />);

    expect(screen.getByTestId('ready-status')).toHaveTextContent('-');
    expect(screen.getByTestId('active-status')).toHaveTextContent('-');
    expect(screen.getByTestId('fallback-status')).toHaveTextContent('-');
    expect(screen.getByTestId('paused-status')).toHaveTextContent('-');
    expect(screen.queryByText('undefined')).not.toBeInTheDocument();
  });

  it('renders condition status values when present', () => {
    rows.push({
      ...scaledObject('cluster-a'),
      readyStatus: 'True',
      activeStatus: 'False',
      fallbackStatus: 'False',
      pausedStatus: 'Unknown',
    });

    render(<ScaledObjectsList />);

    expect(screen.getByTestId('ready-status')).toHaveTextContent('True');
    expect(screen.getByTestId('active-status')).toHaveTextContent('False');
    expect(screen.getByTestId('fallback-status')).toHaveTextContent('False');
    expect(screen.getByTestId('paused-status')).toHaveTextContent('Unknown');
  });
});
