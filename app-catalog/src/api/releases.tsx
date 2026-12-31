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

import { ApiProxy, getHeadlampAPIHeaders, Headlamp } from '@kinvolk/headlamp-plugin/lib';
import semver from 'semver';
import { APP_CATALOG_HELM_REPOSITORY } from '../constants/catalog';
import { helmRequest } from './helmRequest';
import { addRepository, listRepositories } from './repository';

const request = ApiProxy.request;

export function listReleases() {
  return request('/helm/releases/list', {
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
export function fetchChart(name: string): Promise<{ charts: ChartVersion[] }> {
  return helmRequest(`/helm/charts?filter=${encodeURIComponent(name)}`, { method: 'GET' });
}

interface ChartVersion {
  name: string;
  version: string;
  repository: string;
}

async function fetchMatchingCharts(name: string): Promise<ChartVersion[]> {
  const filter = name === APP_CATALOG_HELM_REPOSITORY ? `/${name}` : name;
  const { charts } = await fetchChart(filter);
  return (charts ?? []).filter(
    (chart: ChartVersion) => chart.name === `${chart.repository}/${name}`
  );
}

export async function fetchUpgradeCharts(name: string) {
  const cached = await fetchMatchingCharts(name);
  if (!cached.length) return { charts: cached, refreshFailed: false };

  // Headlamp 0.45 was the first release to preserve credentials and TLS
  // settings when re-registering a Helm repository.
  const version = Headlamp.prototype.getVersion?.()?.VERSION;
  if (typeof version !== 'string' || !semver.satisfies(version, '>=0.45.0')) {
    return { charts: cached, refreshFailed: true };
  }

  try {
    const chartRepositories = new Set(cached.map(chart => chart.repository));
    const { repositories } = await listRepositories();
    const matches = (repositories ?? []).filter(repository =>
      chartRepositories.has(repository.name)
    );
    if (!matches.length) return { charts: cached, refreshFailed: false };

    // Registering an existing repository with the same URL refreshes its Helm index.
    const results = await Promise.allSettled(
      matches.map(repository => addRepository(repository.name, repository.url))
    );
    const refreshedRepositories = new Set(
      matches.filter((_, index) => results[index].status === 'fulfilled').map(repo => repo.name)
    );
    if (!refreshedRepositories.size) return { charts: cached, refreshFailed: true };

    const fresh = await fetchMatchingCharts(name);
    return {
      charts: [
        ...fresh.filter(chart => refreshedRepositories.has(chart.repository)),
        ...cached.filter(chart => !refreshedRepositories.has(chart.repository)),
      ],
      refreshFailed: refreshedRepositories.size < matches.length,
    };
  } catch {
    return { charts: cached, refreshFailed: true };
  }
}
