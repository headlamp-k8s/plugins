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

import { ApiProxy, getHeadlampAPIHeaders } from '@kinvolk/headlamp-plugin/lib';
import { helmRequest } from './helmRequest';

const request = ApiProxy.request;

export function listReleases() {
  return request('/helm/releases/list?all=true', {
    method: 'GET',
    headers: { ...getHeadlampAPIHeaders() },
  });
}

export function listSupersededReleases() {
  // Helm includes historical revisions only when superseded is the sole state requested.
  return request('/helm/releases/list?superseded=true', {
    method: 'GET',
    headers: { ...getHeadlampAPIHeaders() },
  });
}

export function getRelease(namespace: string, releaseName: string) {
  return request(`/helm/releases?name=${releaseName}&namespace=${namespace}`, {
    method: 'GET',
    headers: { ...getHeadlampAPIHeaders() },
  });
}

export function getReleaseHistory(namespace: string, releaseName: string) {
  return request(`/helm/release/history?name=${releaseName}&namespace=${namespace}`, {
    method: 'GET',
    headers: { ...getHeadlampAPIHeaders() },
  });
}

export function deleteRelease(namespace: string, releaseName: string) {
  return request(`/helm/releases/uninstall?name=${releaseName}&namespace=${namespace}`, {
    method: 'DELETE',
    headers: { ...getHeadlampAPIHeaders() },
  });
}

export function rollbackRelease(namespace: string, releaseName: string, version: number) {
  return request(`/helm/releases/rollback?name=${releaseName}&namespace=${namespace}`, {
    method: 'PUT',
    headers: { ...getHeadlampAPIHeaders() },
    body: JSON.stringify({
      name: releaseName,
      namespace: namespace,
      revision: version,
    }),
  });
}

/**
 * Asks Headlamp to install a chart as a new release. Headlamp accepts the
 * request and installs in the background; poll getActionStatus for the result.
 *
 * @returns A promise that rejects with the server's message on failure (see helmRequest).
 */
export function createRelease(
  name: string,
  namespace: string,
  values: string,
  chart: string,
  version: string,
  description: string
) {
  return helmRequest(`/helm/release/install?namespace=${namespace}`, {
    method: 'POST',
    body: JSON.stringify({
      name,
      namespace,
      values,
      chart,
      version,
      description,
    }),
  });
}

export function getActionStatus(name: string, action: string) {
  return request(`/helm/action/status?name=${name}&action=${action}`, {
    method: 'GET',
    headers: { ...getHeadlampAPIHeaders() },
  });
}

/**
 * Asks Headlamp to upgrade a release. Headlamp accepts the request and
 * upgrades in the background; poll getActionStatus for the result.
 *
 * @returns A promise that rejects with the server's message on failure (see helmRequest).
 */
export function upgradeRelease(
  name: string,
  namespace: string,
  values: string,
  chart: string,
  description: string,
  version: string
) {
  return helmRequest(`/helm/releases/upgrade?name=${name}&namespace=${namespace}`, {
    method: 'PUT',
    body: JSON.stringify({
      name,
      namespace,
      values,
      chart,
      description,
      version,
    }),
  });
}

/**
 * Lists the charts in Headlamp's configured repositories whose name matches.
 *
 * @param name - The chart name filter.
 * @returns A promise that rejects with the server's message on failure (see helmRequest).
 */
export function fetchChart(name: string) {
  return helmRequest(`/helm/charts?filter=${name}`, { method: 'GET' });
}
