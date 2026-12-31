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

import { request } from '@kinvolk/headlamp-plugin/lib/ApiProxy';

export const komposeNamespace = 'headlamp-tools';

const generateName = () => {
  return 'kompose-' + Math.random().toString(36).substring(7);
};

/**
 * Create a Kompose pod to convert a Docker Compose file to Kubernetes resources.
 * @param composeBase64 The base64 encoded Docker Compose file.
 * @param komposeImage The image to use for the Kompose container.
 */
export const komposePod = (composeBase64: string, komposeImage: string = '') => {
  return {
    kind: 'Job',
    apiVersion: 'batch/v1',
    metadata: {
      name: generateName(),
      namespace: komposeNamespace,
    },
    spec: {
      activeDeadlineSeconds: 120,
      template: {
        spec: {
          restartPolicy: 'Never',
          terminationGracePeriodSeconds: 30,
          tolerations: [
            {
              operator: 'Exists',
            },
          ],
          containers: [
            {
              name: 'kompose',
              image: komposeImage || 'femtopixel/kompose',
              command: ['sh', '-c'],
              args: [
                `echo "${btoa(
                  composeBase64
                )}" | base64 -d | kompose convert -o /k8s-kompose.yml -f - 2> /k8s-kompose-error.yml && echo KOMPOSE_OUTPUT=$(base64 /k8s-kompose.yml)__ENDOUTPUT__ || echo KOMPOSE_ERROR=$(cat /k8s-kompose-error.yml)__ENDERROR__`,
              ],
            },
          ],
        },
      },
    },
  };
};

/**
 * Get the output from the Kompose conversion.
 * @param logs The logs from the Kompose pod.
 */
export function getKomposeOutput(logs: string) {
  const output = {
    data: '',
    isError: false,
  };

  // Look for the error block
  const errorStart = logs.indexOf('KOMPOSE_ERROR=');
  if (errorStart !== -1) {
    const errorEnd = logs.indexOf('__ENDERROR__', errorStart);
    if (errorEnd !== -1) {
      output.isError = true;
      output.data = logs.slice(errorStart + 'KOMPOSE_ERROR='.length, errorEnd);
      return output;
    }
  }

  // Look for the output block
  const outputStart = logs.indexOf('KOMPOSE_OUTPUT=');
  if (outputStart !== -1) {
    const outputEnd = logs.indexOf('__ENDOUTPUT__', outputStart);
    if (outputEnd !== -1) {
      const encoded = logs.slice(outputStart + 'KOMPOSE_OUTPUT='.length, outputEnd);
      try {
        output.data = atob(encoded.replace(/ /g, '\n'));
      } catch (e) {
        output.isError = true;
        output.data = 'Failed to decode kompose output.';
      }
      return output;
    }
  }

  output.isError = true;
  output.data = 'Failed to get any output from conversion.';
  return output;
}

export function readKomposeOutput(
  pod: { cluster: string; getName(): string; getNamespace(): string; status?: { phase?: string } },
  signal: AbortSignal
): Promise<ReturnType<typeof getKomposeOutput>> | null {
  if (pod.status?.phase !== 'Succeeded' && pod.status?.phase !== 'Failed') return null;
  if (signal.aborted) return Promise.reject(signal.reason);

  // Passing a signal overrides Headlamp's request timeout on older versions.
  const controller = new AbortController();
  const abortRequest = () => controller.abort(signal.reason);
  signal.addEventListener('abort', abortRequest, { once: true });
  const timeout = setTimeout(() => {
    controller.abort(new DOMException('Timed out fetching Kompose logs', 'AbortError'));
  }, 120_000);

  const path = `/api/v1/namespaces/${pod.getNamespace()}/pods/${pod.getName()}/log?container=kompose`;
  return request(path, { cluster: pod.cluster, isJSON: false, signal: controller.signal })
    .then(response => response.text())
    .then(getKomposeOutput)
    .catch(error => {
      throw controller.signal.aborted ? controller.signal.reason : error;
    })
    .finally(() => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abortRequest);
    });
}
