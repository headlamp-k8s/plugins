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

import type { KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import type { KServiceResource } from './kservice';

/**
 * Builds the sample Knative Service that the Create dialog starts from.
 *
 * The sample has to pass the Knative webhook on a default install, so it leaves out pod fields
 * that need a feature flag, and it sets visibility on the Service, where Knative reads it.
 *
 * @param baseObject - The generic object from KubeObject.getBaseObject, with apiVersion and kind.
 * @returns The sample Knative Service.
 */
export function buildKServiceBaseObject(baseObject: KubeObjectInterface): KServiceResource {
  return {
    ...baseObject,
    metadata: {
      ...baseObject.metadata,
      name: 'sample-internal-app',
      namespace: 'default',
      labels: {
        'networking.knative.dev/visibility': 'cluster-local',
      },
    },
    spec: {
      template: {
        metadata: {
          annotations: {
            'autoscaling.knative.dev/min-scale': '0',
          },
        },
        spec: {
          containers: [
            {
              name: 'user-container',
              image: 'gcr.io/knative-samples/helloworld-go',
              env: [
                {
                  name: 'TARGET',
                  value: 'Go Sample v1',
                },
              ],
              readinessProbe: {
                httpGet: {
                  path: '/healthz',
                  port: 8080,
                  scheme: 'HTTP',
                },
              },
              livenessProbe: {
                httpGet: {
                  path: '/healthz',
                  port: 8080,
                  scheme: 'HTTP',
                },
              },
              imagePullPolicy: 'IfNotPresent',
              ports: [
                {
                  containerPort: 8080,
                  name: 'http1',
                  protocol: 'TCP',
                },
              ],
              resources: {
                limits: {
                  cpu: '2',
                  memory: '4Gi',
                },
                requests: {
                  cpu: '2',
                  memory: '4Gi',
                },
              },
            },
          ],
          imagePullSecrets: [],
        },
      },
    },
  };
}
