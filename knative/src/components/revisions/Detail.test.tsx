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

import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { isKnativeComponentInstalled } from '../../isKnativeInstalled';
import { RevisionDetail } from './Detail';

const context = vi.hoisted(() => ({
  cluster: 'cluster-a' as string | null,
  selectedClusters: ['cluster-a', 'cluster-b'],
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { useCluster: () => context.cluster },
}));

vi.mock('../../hooks/useClusters', () => ({
  useClusters: () => context.selectedClusters,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ name: 'hello-00001', namespace: 'orders' }),
}));

vi.mock('../../isKnativeInstalled', () => ({
  isKnativeComponentInstalled: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  DetailsGrid: ({
    cluster,
    name,
    namespace,
  }: {
    cluster?: string;
    name: string;
    namespace: string;
  }) => <div>{`${cluster}/${namespace}/${name}`}</div>,
  Link: () => null,
}));

vi.mock('../../resources/knative', () => ({ KRevision: {}, KService: {} }));

/** Renders its children, standing in for the page's context providers. */
function Passthrough({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

vi.mock('../common/activity/Activity', () => ({
  ActivitiesProvider: Passthrough,
  ActivitiesRenderer: () => null,
  KNATIVE_ACTIVITY_CONTAINER_ID: 'activity',
}));
vi.mock('../common/ConditionsSection', () => ({ default: () => null }));
vi.mock('./detail/header/RevisionDeleteHeaderButton', () => ({
  RevisionDeleteHeaderButton: () => null,
}));
vi.mock('./detail/header/RevisionViewYamlHeaderButton', () => ({
  RevisionViewYamlHeaderButton: () => null,
}));
vi.mock('./detail/permissions/RevisionPermissionsProvider', () => ({
  RevisionPermissionsProvider: Passthrough,
}));
vi.mock('./detail/sections/containers/ContainerSection', () => ({ ContainerSection: () => null }));

describe('RevisionDetail', () => {
  beforeEach(() => {
    context.cluster = 'cluster-a';
    vi.mocked(isKnativeComponentInstalled).mockReset();
    vi.mocked(isKnativeComponentInstalled).mockImplementation(
      async (_component, clusters) =>
        clusters.length > 0 && clusters.every(cluster => cluster === 'cluster-a')
    );
  });

  it('shows the Revision when another selected cluster has no Serving', async () => {
    render(<RevisionDetail />);

    expect(await screen.findByText('cluster-a/orders/hello-00001')).toBeTruthy();
    expect(isKnativeComponentInstalled).toHaveBeenCalledWith('serving', ['cluster-a']);
  });

  it('shows the banner when the Revision cluster has no Serving', async () => {
    context.cluster = 'cluster-b';
    render(<RevisionDetail />);

    expect(await screen.findByText(/Knative Serving was not detected/)).toBeTruthy();
    expect(screen.queryByText('cluster-b/orders/hello-00001')).toBeNull();
    expect(isKnativeComponentInstalled).toHaveBeenCalledWith('serving', ['cluster-b']);
  });
});
