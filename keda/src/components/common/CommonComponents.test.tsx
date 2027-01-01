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

import { render } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClusterTriggerAuthentication } from '../../resources/clusterTriggerAuthentication';
import { TriggerAuthentication } from '../../resources/triggerAuthentication';
import { BaseKedaAuthenticationList } from './CommonComponents';

/** The props of Headlamp's `Link` that the test records. */
type LinkProps = {
  routeName: string;
  params: Record<string, string>;
  activeCluster?: string;
};

/** A column as the list hands it to Headlamp's ResourceListView. */
type Column = string | { render?: (item: unknown) => React.ReactNode };

const links = vi.hoisted(() => [] as LinkProps[]);
const rows = vi.hoisted(() => [] as unknown[]);

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {},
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
            <span key={`${rowIndex}-${colIndex}`}>{column.render?.(row)}</span>
          )
        )
      )}
    </>
  ),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common/EmptyContent', () => ({
  default: () => null,
}));
vi.mock('@kinvolk/headlamp-plugin/lib/k8s/api/v2/ApiError', () => ({ ApiError: class {} }));
vi.mock('@kinvolk/headlamp-plugin/lib/k8s/job', () => ({ default: class {} }));
vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({ formatDuration: () => '' }));
vi.mock('../../hooks/useKedaInstalled', () => ({
  useKedaInstalled: () => ({ isKedaInstalled: true, isKedaCheckLoading: false }),
}));
vi.mock('../../resources/triggerAuthentication', () => ({
  TriggerAuthentication: { isNamespaced: true },
}));
vi.mock('../../resources/clusterTriggerAuthentication', () => ({
  ClusterTriggerAuthentication: { isNamespaced: false },
}));
vi.mock('../../resources/scaledjob', () => ({ ScaledJob: {} }));
vi.mock('../../resources/scaledobject', () => ({ ScaledObject: {} }));

/** A TriggerAuthentication as a multi-cluster list returns it, tagged with its cluster. */
function triggerAuthentication(cluster: string, namespace: string) {
  return { cluster, metadata: { name: 'auth', namespace } };
}

describe('BaseKedaAuthenticationList', () => {
  beforeEach(() => {
    links.length = 0;
    rows.length = 0;
  });

  it('links the namespace to the cluster each row comes from', () => {
    rows.push(
      triggerAuthentication('cluster-a', 'only-a'),
      triggerAuthentication('cluster-b', 'only-b')
    );

    render(<BaseKedaAuthenticationList resourceType={TriggerAuthentication} />);

    expect(links).toEqual([
      { routeName: 'namespace', params: { name: 'only-a' }, activeCluster: 'cluster-a' },
      { routeName: 'namespace', params: { name: 'only-b' }, activeCluster: 'cluster-b' },
    ]);
  });

  it('shows no namespace link for the cluster-scoped ClusterTriggerAuthentications', () => {
    rows.push({ cluster: 'cluster-a', metadata: { name: 'auth' } });

    render(<BaseKedaAuthenticationList resourceType={ClusterTriggerAuthentication} />);

    expect(links).toEqual([]);
  });
});
