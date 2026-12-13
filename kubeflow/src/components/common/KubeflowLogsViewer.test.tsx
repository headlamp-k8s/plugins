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
import { describe, expect, it, vi } from 'vitest';
import { TrainJobLogsViewer } from './KubeflowLogsViewer';

/** Pods in the namespace, filtered by label selector the way the API server does it. */
const podsInNamespace = vi.hoisted(() => {
  const pod = (name: string, jobSet: string) => ({
    metadata: { name, labels: { 'jobset.sigs.k8s.io/jobset-name': jobSet } },
    status: { phase: 'Running' },
    spec: { containers: [{ name: 'node' }] },
    getLogs: () => () => {},
  });
  return [
    pod('mnist-node-0-0-x7k2p', 'mnist'),
    pod('mnist-large-node-0-0-b4d9q', 'mnist-large'),
    pod('bert-large-node-0-0-q8s5t', 'bert-large'),
  ];
});

vi.mock('@iconify/react', () => ({ Icon: () => null }));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  Activity: { launch: () => {} },
  CommonComponents: {
    LogViewer: ({ title, logs }: { title: string; logs: string[] }) => (
      <div>
        <h1>{title}</h1>
        {logs.join('')}
      </div>
    ),
  },
  K8s: {
    ResourceClasses: {
      Pod: {
        useList: ({ labelSelector }: { labelSelector?: string }) => {
          const [key, value] = labelSelector?.split('=') ?? [];
          const pods = key
            ? podsInNamespace.filter(
                pod => (pod.metadata.labels as Record<string, string>)[key] === value
              )
            : podsInNamespace;
          return [pods, null];
        },
        useGet: (name: string) => [
          podsInNamespace.find(pod => pod.metadata.name === name) ?? null,
          null,
        ],
      },
    },
  },
}));

describe('TrainJobLogsViewer', () => {
  it('does not open the logs of a TrainJob whose name starts with this one', () => {
    render(<TrainJobLogsViewer jobName="mnist" namespace="ml" />);

    expect(screen.getByRole('heading').textContent).toBe('Logs: mnist (mnist-node-0-0-x7k2p)');
  });

  it('reports no pods when only a similarly named TrainJob has pods', () => {
    render(<TrainJobLogsViewer jobName="bert" namespace="ml" />);

    expect(screen.getByText(/No pods found for TrainJob bert\./)).toBeTruthy();
  });
});
