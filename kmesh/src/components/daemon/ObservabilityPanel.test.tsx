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

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ObservabilityPanel from './ObservabilityPanel';

const mockUseKmeshDaemonPods = vi.fn();
const mockUseKmeshLoggers = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  ),
}));

vi.mock('../../hooks/useKmeshDaemonPods', () => ({
  useKmeshDaemonPods: () => mockUseKmeshDaemonPods(),
}));

vi.mock('../../hooks/useDaemonRequest', () => ({
  useKmeshLoggers: (...args: unknown[]) => mockUseKmeshLoggers(...args),
}));

vi.mock('../../utils/kmeshDaemonProxy', () => ({
  daemonRequest: vi.fn(),
}));

describe('ObservabilityPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseKmeshDaemonPods.mockReturnValue({
      loading: false,
      error: null,
      pods: [
        {
          name: 'kmesh-pod-1',
          namespace: 'kmesh-system',
          nodeName: 'node-1',
          phase: 'Running',
          ready: true,
          podIP: '10.0.0.1',
        },
      ],
      readyPod: {
        name: 'kmesh-pod-1',
        namespace: 'kmesh-system',
        nodeName: 'node-1',
        phase: 'Running',
        ready: true,
        podIP: '10.0.0.1',
      },
    });
  });

  it('clears the logger fetch error once loggers load successfully', () => {
    mockUseKmeshLoggers.mockReturnValue({
      status: 'loading',
      data: null,
      error: null,
    });

    const { rerender } = render(<ObservabilityPanel />);

    mockUseKmeshLoggers.mockReturnValue({
      status: 'error',
      data: null,
      error: '503 Service Unavailable',
    });

    rerender(<ObservabilityPanel />);
    expect(
      screen.getByText(/Failed to fetch available loggers: 503 Service Unavailable/)
    ).toBeTruthy();

    mockUseKmeshLoggers.mockReturnValue({
      status: 'success',
      data: ['default', 'bpf'],
      error: null,
    });

    rerender(<ObservabilityPanel />);
    expect(screen.queryByText(/Failed to fetch available loggers:/)).toBeNull();
  });
});
