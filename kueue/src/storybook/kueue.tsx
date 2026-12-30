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

import store from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { WebSocketInterceptor } from '@mswjs/interceptors/WebSocket';
import type { Decorator } from '@storybook/react';
import { within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useEffect } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { AdmissionCheck } from '../resources/admissionCheck';
import { ClusterQueue } from '../resources/clusterQueue';
import { LocalQueue } from '../resources/localQueue';
import { ResourceFlavor } from '../resources/resourceFlavor';
import { Workload } from '../resources/workload';
import { kueueApiGroup, kueueApiVersions } from '../utils/kueueApi';
import {
  clusterQueues,
  localQueues,
  pendingWorkload,
  resourceFlavors,
  workloads,
} from './fixtures';

export const withHeadlamp: Decorator = function WithHeadlamp(Story) {
  useEffect(() => {
    const watches = new WebSocketInterceptor();
    watches.on('connection', ({ client, server }) => {
      if (!client.url.searchParams.has('watch')) {
        server.connect();
      }
    });
    watches.apply();
    return () => watches.dispose();
  }, []);

  return (
    <Provider store={store}>
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    </Provider>
  );
};

const apiVersion = kueueApiVersions[0];
const resources = [
  [ClusterQueue, clusterQueues],
  [LocalQueue, localQueues],
  [ResourceFlavor, resourceFlavors],
  [Workload, workloads],
  [AdmissionCheck, []],
] as const;

function listResponse(kind: string, items: readonly unknown[], version = apiVersion) {
  return HttpResponse.json({
    kind: `${kind}List`,
    apiVersion: version,
    metadata: { resourceVersion: '1' },
    items,
  });
}

export function kueueParameters(state: 'populated' | 'empty' | 'denied' = 'populated') {
  const story = [
    http.get('https://api.iconify.design/mdi.json', () => HttpResponse.json({})),
    http.get(`*/apis/${kueueApiGroup}`, () => HttpResponse.json({ name: kueueApiGroup })),
    http.post('*/apis/authorization.k8s.io/v1/selfsubjectaccessreviews', () =>
      HttpResponse.json({ status: { allowed: state !== 'denied' } })
    ),
    ...kueueApiVersions
      .slice(1)
      .map(version =>
        http.get(`*/apis/${version}/*`, () => new HttpResponse(null, { status: 404 }))
      ),
    http.get('*/api/v1/namespaces', () =>
      listResponse('Namespace', [{ metadata: { name: 'default' } }], 'v1')
    ),
    http.get('*/api/v1/events', () => listResponse('Event', [], 'v1')),
    http.get('*/api/v1/namespaces/:namespace/events', () => listResponse('Event', [], 'v1')),
    http.get('*/apis/visibility.kueue.x-k8s.io/v1beta2/*/:queue/pendingworkloads', ({ params }) =>
      HttpResponse.json({
        items:
          params.queue === 'team-a' || params.queue === 'team-a-queue' ? [pendingWorkload] : [],
      })
    ),
    ...resources.flatMap(([{ apiName, kind, isNamespaced }, items]) => {
      const path = `*/apis/${apiVersion}/${apiName}`;
      const namespacedPath = `*/apis/${apiVersion}/namespaces/:namespace/${apiName}`;
      const list = (namespace?: string) =>
        listResponse(
          kind,
          state === 'empty'
            ? []
            : items.filter(item => !namespace || item.metadata.namespace === namespace)
        );
      return [
        http.get(path, () => list()),
        ...(isNamespaced
          ? [
              http.get<{ namespace: string }>(namespacedPath, ({ params }) =>
                list(params.namespace)
              ),
            ]
          : []),
        http.get(`${isNamespaced ? namespacedPath : path}/:name`, ({ params }) => {
          const item = items.find(
            ({ metadata }) =>
              metadata.name === params.name && metadata.namespace === params.namespace
          );
          return item ? HttpResponse.json(item) : new HttpResponse(null, { status: 404 });
        }),
      ];
    }),
  ];
  return { msw: { handlers: { base: null, story } } };
}

export function shows(...labels: (string | RegExp)[]) {
  return async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const canvas = within(canvasElement);
    for (const label of labels) {
      await canvas.findAllByText(label, {}, { timeout: 5000 });
    }
  };
}
