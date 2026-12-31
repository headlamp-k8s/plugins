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

import './index';
import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import { lightTheme } from '@kinvolk/headlamp-plugin/lib/components/App/defaultAppThemes';
import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/K8s/cluster';
import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import store from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SnackbarProvider } from 'notistack';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { getConfigStore } from './util';

const processors = vi.hoisted(() => ({
  sections: (() => []) as (resource: unknown, sections: unknown[]) => { section: ReactNode }[],
  actions: (() => []) as (resource: unknown, actions: unknown[]) => { action: ReactNode }[],
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    ApiProxy: { ...actual.ApiProxy, request: vi.fn() },
    registerDetailsViewSectionsProcessor: processor => (processors.sections = processor),
    registerDetailsViewHeaderActionsProcessor: processor => (processors.actions = processor),
    registerPluginSettings: vi.fn(),
  };
});

const configStore = getConfigStore();

/** Builds a resource of cluster `beta`, while the current cluster is `alpha`. */
function betaResource(kind: string, apiVersion: string, fields: object = {}) {
  const metadata = { name: 'demo', namespace: 'default', labels: {} };
  return { kind, cluster: 'beta', jsonData: { kind, apiVersion, metadata, ...fields }, ...fields };
}

/** Renders on a list page with both clusters selected, as in the side panel. */
function renderInPlugin(children: ReactNode) {
  return render(
    <Provider store={store}>
      <SnackbarProvider>
        <BrowserRouter>
          <ThemeProvider theme={createMuiTheme(lightTheme)}>{children}</ThemeProvider>
        </BrowserRouter>
      </SnackbarProvider>
    </Provider>
  );
}

describe('metrics of a resource outside the current cluster', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/c/alpha+beta/deployments');
    vi.clearAllMocks();
    vi.stubGlobal(
      'ResizeObserver',
      class ResizeObserver {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
    );
    vi.mocked(ApiProxy.request).mockImplementation(
      async () =>
        new Response(JSON.stringify({ status: 'success', data: { result: [] } }), { status: 200 })
    );
    configStore.set({
      alpha: { isMetricsEnabled: true, autoDetect: false, address: 'alpha/prometheus:9090' },
      beta: { isMetricsEnabled: true, autoDetect: false, address: 'beta/prometheus:9090' },
    });
  });

  test.each([
    ['Deployment', 'apps/v1', {}],
    ['Pod', 'v1', {}],
    ['PersistentVolumeClaim', 'v1', {}],
    ['ScaledObject', 'keda.sh/v1alpha1', { spec: {}, status: { hpaName: 'demo' } }],
    ['NodePool', 'karpenter.sh/v1', {}],
    ['Kafka', 'kafka.strimzi.io/v1', {}],
    ['Service', 'serving.knative.dev/v1', {}],
    ['Queue', 'scheduling.volcano.sh/v1beta1', {}],
    ['MachineDeployment', 'cluster.x-k8s.io/v1beta1', {}],
    ['Workflow', 'tinkerbell.org/v1alpha1', {}],
  ])('queries the cluster of the %s', async (kind, apiVersion, fields) => {
    const resource = betaResource(kind, apiVersion, fields);
    const [, metrics] = processors.sections(resource, [{ id: 'MAIN_HEADER' }]);

    renderInPlugin(metrics.section);

    await waitFor(() => expect(ApiProxy.request).toHaveBeenCalled());
    for (const [url, params] of vi.mocked(ApiProxy.request).mock.calls) {
      expect(url).toContain('/namespaces/beta/services/prometheus:9090/');
      expect(params).toMatchObject({ cluster: 'beta' });
    }
  });

  test('turns metrics on and off for the cluster of the resource', async () => {
    const resource = betaResource('Deployment', 'apps/v1');
    const [button] = processors.actions(resource as unknown as KubeObject, []);

    renderInPlugin(button.action);
    fireEvent.click(await screen.findByRole('button', { name: 'Hide Prometheus metrics' }));

    expect(configStore.get()).toMatchObject({
      alpha: { isMetricsEnabled: true },
      beta: { isMetricsEnabled: false },
    });
  });
});
