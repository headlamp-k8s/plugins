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
import { KServiceDetail } from './Detail';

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
  useParams: () => ({ name: 'hello', namespace: 'orders' }),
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

vi.mock('../../resources/knative', () => ({ KService: {} }));
vi.mock('../../resources/knative/resourceData', () => ({ findReadyCondition: () => undefined }));

/** Renders its children, standing in for the page's context providers. */
function Passthrough({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

vi.mock('../common/activity/Activity', () => ({
  ActivitiesProvider: Passthrough,
  ActivitiesRenderer: () => null,
  KNATIVE_ACTIVITY_CONTAINER_ID: 'activity',
}));
vi.mock('../common/ReadyStatusLabel', () => ({ ReadyStatusLabel: () => null }));
vi.mock('./detail/hooks/useKServiceEditMode', () => ({
  KServiceEditContextProvider: Passthrough,
}));
vi.mock('./detail/restart/KServiceRestartProvider', () => ({
  KServiceRestartProvider: Passthrough,
}));
vi.mock('./detail/permissions/KServicePermissionsProvider', () => ({
  KServicePermissionsProvider: Passthrough,
}));
vi.mock('./detail/header/KServiceEditToggleHeaderAction', () => ({
  KServiceEditToggleHeaderAction: () => null,
}));
vi.mock('./detail/header/KServiceHeaderActions', () => ({ KServiceHeaderActions: () => null }));
vi.mock('./detail/header/KServiceLogsHeaderButton', () => ({
  KServiceLogsHeaderButton: () => null,
}));
vi.mock('./detail/header/KServiceViewYamlHeaderButton', () => ({
  KServiceViewYamlHeaderButton: () => null,
}));
vi.mock('./detail/sections/autoscaling/AutoscalingSection', () => ({
  AutoscalingSection: () => null,
}));
vi.mock('./detail/sections/networking/NetworkingSection', () => ({
  IngressClassValue: () => null,
  NetworkingSection: () => null,
}));
vi.mock('./detail/sections/overview/OverviewSection', () => ({ OverviewSection: () => null }));
vi.mock('./detail/sections/pods/PodsSection', () => ({ PodsSection: () => null }));
vi.mock('./detail/sections/traffic/TrafficSection', () => ({ TrafficSection: () => null }));

describe('KServiceDetail', () => {
  beforeEach(() => {
    context.cluster = 'cluster-a';
    vi.mocked(isKnativeComponentInstalled).mockReset();
    vi.mocked(isKnativeComponentInstalled).mockImplementation(
      async (_component, clusters) =>
        clusters.length > 0 && clusters.every(cluster => cluster === 'cluster-a')
    );
  });

  it('shows the Service when another selected cluster has no Serving', async () => {
    render(<KServiceDetail />);

    expect(await screen.findByText('cluster-a/orders/hello')).toBeTruthy();
    expect(isKnativeComponentInstalled).toHaveBeenCalledWith('serving', ['cluster-a']);
  });

  it('shows the banner when the Service cluster has no Serving', async () => {
    context.cluster = 'cluster-b';
    render(<KServiceDetail />);

    expect(await screen.findByText(/Knative Serving was not detected/)).toBeTruthy();
    expect(screen.queryByText('cluster-b/orders/hello')).toBeNull();
    expect(isKnativeComponentInstalled).toHaveBeenCalledWith('serving', ['cluster-b']);
  });
});
