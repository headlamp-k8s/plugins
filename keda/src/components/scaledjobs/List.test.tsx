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
import { ScaledJobsList } from './List';

/** A column as the list hands it to Headlamp's ResourceListView. */
type Column =
  | string
  | {
      id?: string;
      getValue?: ((item: unknown) => React.ReactNode) | null;
      render?: (item: unknown) => React.ReactNode;
    };

const rows = vi.hoisted(() => [] as unknown[]);

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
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

vi.mock('../../resources/scaledjob', () => ({ ScaledJob: {} }));
vi.mock('../common/CommonComponents', () => ({
  KedaInstallCheck: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

/** Builds a minimal ScaledJob fixture with optional status getters. */
function scaledJob(overrides: Record<string, unknown> = {}) {
  return {
    metadata: { name: 'job-a', namespace: 'default' },
    minReplicaCount: 0,
    maxReplicaCount: 10,
    spec: {},
    status: {},
    ...overrides,
  };
}

describe('ScaledJobsList', () => {
  beforeEach(() => {
    rows.length = 0;
  });

  it('renders "-" instead of "undefined" when status conditions are missing', () => {
    rows.push(scaledJob());

    render(<ScaledJobsList />);

    expect(screen.getByTestId('ready-status')).toHaveTextContent('-');
    expect(screen.getByTestId('active-status')).toHaveTextContent('-');
    expect(screen.getByTestId('paused-status')).toHaveTextContent('-');
    expect(screen.queryByText('undefined')).not.toBeInTheDocument();
  });

  it('renders condition status values when present', () => {
    rows.push(
      scaledJob({
        readyStatus: 'True',
        activeStatus: 'False',
        pausedStatus: 'Unknown',
      })
    );

    render(<ScaledJobsList />);

    expect(screen.getByTestId('ready-status')).toHaveTextContent('True');
    expect(screen.getByTestId('active-status')).toHaveTextContent('False');
    expect(screen.getByTestId('paused-status')).toHaveTextContent('Unknown');
  });
});
