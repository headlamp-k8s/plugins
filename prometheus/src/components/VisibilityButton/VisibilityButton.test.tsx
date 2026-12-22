/*
 * Copyright 2025 The Kubernetes Authors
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

import '@testing-library/jest-dom/vitest';
import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';
import store from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { fireEvent, render, screen } from '@testing-library/react';
import { SnackbarProvider } from 'notistack';
import { Provider } from 'react-redux';
import { getConfigStore } from '../../util';
import type { EventingResource } from '../Chart/KnativeEventingChart/eventingTarget';
import { VisibilityButton } from './VisibilityButton';

const policy = vi.hoisted(() => ({
  hidden: new Set<string>(),
  disabled: new Set<string>(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    K8s: { ...actual.K8s, useCluster: () => 'alpha' },
    Settings: {
      get: () => undefined,
      isHidden: (_plugin: string, cluster: string, ...nested: string[]) =>
        policy.hidden.has([cluster, ...nested].join('.')),
      isDisabled: (_plugin: string, cluster: string, ...nested: string[]) =>
        policy.disabled.has([cluster, ...nested].join('.')),
    },
  };
});

const broker = {
  kind: 'Broker',
  jsonData: {
    kind: 'Broker',
    apiVersion: 'eventing.knative.dev/v1',
    metadata: { name: 'default', namespace: 'shop', uid: 'broker-uid' },
  },
} satisfies EventingResource;

const configStore = getConfigStore();

/**
 * Renders the button on a Broker's page while the current cluster is `alpha`.
 *
 * @param cluster - The cluster given to the button.
 * @returns The rendered button.
 */
function renderButton(cluster?: string) {
  return render(
    <Provider store={store}>
      <SnackbarProvider>
        <VisibilityButton resource={broker as KubeObject} cluster={cluster} />
      </SnackbarProvider>
    </Provider>
  );
}

describe('VisibilityButton', () => {
  beforeEach(() => {
    policy.hidden.clear();
    policy.disabled.clear();
    configStore.set({ alpha: { isMetricsEnabled: true }, beta: { isMetricsEnabled: false } });
  });

  test('shows and turns on the metrics of the cluster it is given', async () => {
    renderButton('beta');

    fireEvent.click(await screen.findByRole('button', { name: 'Show Prometheus metrics' }));

    expect(await screen.findByRole('button', { name: 'Hide Prometheus metrics' })).toBeTruthy();
    expect(configStore.get()).toMatchObject({
      alpha: { isMetricsEnabled: true },
      beta: { isMetricsEnabled: true },
    });
  });

  test('uses the current cluster when it is given none', async () => {
    renderButton();

    fireEvent.click(await screen.findByRole('button', { name: 'Hide Prometheus metrics' }));

    expect(await screen.findByRole('button', { name: 'Show Prometheus metrics' })).toBeTruthy();
    expect(configStore.get()).toMatchObject({
      alpha: { isMetricsEnabled: false },
      beta: { isMetricsEnabled: false },
    });
  });

  test('reports invalid settings without overwriting the saved endpoint', async () => {
    const saved = {
      autoDetect: false,
      address: 'monitoring/prometheus:9090',
      subPath: 'custom',
      tinkerbellJob: 'x'.repeat(256),
    };
    configStore.set({ alpha: saved });
    renderButton();

    fireEvent.click(await screen.findByRole('button', { name: 'Show Prometheus metrics' }));
    expect(configStore.get().alpha).toEqual(saved);
    expect(await screen.findByText(/check the Prometheus settings/i)).toBeVisible();
  });

  test('hides the control for a hidden cluster policy', async () => {
    policy.hidden.add('beta.isMetricsEnabled');

    renderButton('beta');

    expect(screen.queryByRole('button')).toBeNull();
  });

  test('disables the control for a disabled cluster policy', async () => {
    policy.disabled.add('beta.isMetricsEnabled');

    renderButton('beta');
    const button = await screen.findByRole('button', {
      name: 'Show Prometheus metrics',
    });
    expect(button).toHaveProperty('disabled', true);

    fireEvent.click(button);
    expect(configStore.get()).toMatchObject({
      beta: { isMetricsEnabled: false },
    });
  });
});
