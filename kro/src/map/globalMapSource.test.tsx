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
import { getOwnershipElements, InstanceNodeDetails } from './globalMapSource';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {},
  },
}));

vi.mock('../resources/resourceGraphDefinition', () => ({
  ResourceGraphDefinition: {},
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: ({
    routeName,
    activeCluster,
    children,
  }: {
    routeName: string;
    activeCluster?: string;
    children: React.ReactNode;
  }) => (
    <a href={`#${routeName}`} data-route={routeName} data-cluster={activeCluster ?? ''}>
      {children}
    </a>
  ),
  NameValueTable: ({ rows }: { rows: { name: string; value: React.ReactNode }[] }) => (
    <dl>
      {rows.map(row => (
        <div key={row.name}>
          <dt>{row.name}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  ),
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
}));

describe('globalMapSource', () => {
  it('captures item.cluster on synthesized instance nodes and passes it to InstanceNodeDetails links', () => {
    const { nodes } = getOwnershipElements({
      cluster: 'cluster-gamma',
      metadata: { uid: 'pod-uid-1' },
      jsonData: {
        metadata: {
          labels: {
            'kro.run/instance-id': 'inst-1',
            'kro.run/instance-name': 'my-app',
            'kro.run/instance-namespace': 'apps',
            'kro.run/instance-kind': 'WebApp',
            'kro.run/resource-graph-definition-name': 'webapp-rgd',
          },
        },
      },
    } as never);

    expect(nodes).toHaveLength(1);
    expect(nodes[0].data?.cluster).toBe('cluster-gamma');

    const { rerender } = render(<InstanceNodeDetails node={nodes[0]} />);
    const namespacedLink = screen.getByText('Open instance view').closest('a');
    expect(namespacedLink?.getAttribute('data-cluster')).toBe('cluster-gamma');

    rerender(
      <InstanceNodeDetails
        node={{
          ...nodes[0],
          data: {
            cluster: 'cluster-delta',
            name: 'global-app',
            kind: 'ClusterApp',
            rgdName: 'cluster-rgd',
          },
        }}
      />
    );
    const clusterScopedLink = screen.getByText('Open instance view').closest('a');
    expect(clusterScopedLink?.getAttribute('data-cluster')).toBe('cluster-delta');
  });
});
