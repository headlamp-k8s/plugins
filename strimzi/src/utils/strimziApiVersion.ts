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

/**
 * Strimzi API version detection.
 *
 * Probes the standard Kubernetes API-groups discovery endpoint (/apis) once
 * per cluster and page load to determine whether Strimzi is installed and
 * which API version it serves. Results are kept per cluster, because each
 * cluster can run a different Strimzi release.
 *
 * Strimzi 1.0.0 promoted all CRDs to v1 and retired v1beta2.
 * Earlier releases only serve v1beta2.
 * If kafka.strimzi.io is absent from the API groups list, Strimzi is not
 * installed and the plugin should render a friendly empty state rather than
 * making API calls that will all return 404.
 */
import { ApiProxy, Utils } from '@kinvolk/headlamp-plugin/lib';

export interface StrimziApiVersions {
  /** False while the probe is still in flight. */
  ready: boolean;
  /** True if the kafka.strimzi.io API group was found on the cluster. */
  installed: boolean;
  /** Version served by kafka.strimzi.io (Kafka, KafkaTopic, KafkaUser, …). */
  kafka: string;
  /** Version served by core.strimzi.io (StrimziPodSet). */
  core: string;
}

/** Used before the probe resolves (optimistic: don't flash "not installed"). */
const PENDING_VERSIONS: StrimziApiVersions = {
  ready: false,
  installed: true,
  kafka: 'v1beta2',
  core: 'v1beta2',
};

/** Probe results, keyed by cluster name. */
const _cache = new Map<string, StrimziApiVersions>();
/** One shared promise per cluster so we never fire more than one /apis request. */
const _probePromises = new Map<string, Promise<StrimziApiVersions>>();

/** Uses the given cluster, or the cluster in the current URL. */
function clusterKey(cluster?: string | null): string {
  return cluster ?? Utils.getCluster() ?? '';
}

interface ApiGroup {
  name: string;
  versions: Array<{ version: string }>;
  preferredVersion?: { version: string };
}

function pickVersion(group: ApiGroup): string {
  // Prefer the server-advertised preferredVersion; fall back to checking the
  // versions list for v1, then default to v1beta2.
  if (group.preferredVersion?.version) return group.preferredVersion.version;
  const versions = group.versions.map(v => v.version);
  return versions.includes('v1') ? 'v1' : 'v1beta2';
}

/**
 * Runs the probe. Throws on transient failures (network, auth) so that the
 * caller can choose not to cache the result and retry on the next call.
 */
async function runProbe(cluster: string): Promise<StrimziApiVersions> {
  const data = await ApiProxy.request('/apis', cluster ? { cluster } : {});
  const groups: ApiGroup[] = data?.groups ?? [];

  const kafkaGroup = groups.find(g => g.name === 'kafka.strimzi.io');
  const coreGroup = groups.find(g => g.name === 'core.strimzi.io');

  if (!kafkaGroup) {
    // API discovery worked but kafka.strimzi.io is absent: Strimzi is not installed.
    return { ready: true, installed: false, kafka: 'v1beta2', core: 'v1beta2' };
  }

  return {
    ready: true,
    installed: true,
    kafka: pickVersion(kafkaGroup),
    core: coreGroup ? pickVersion(coreGroup) : 'v1beta2',
  };
}

/**
 * Resolves the Strimzi API versions available on the given cluster, or on
 * the current cluster when none is given.
 *
 * The result is cached per cluster after a successful probe. On transient failures
 * (network errors, proxy not ready) the promise is cleared so the next
 * caller will retry rather than permanently pinning to the v1beta2 default.
 */
export function resolveStrimziApiVersions(cluster?: string | null): Promise<StrimziApiVersions> {
  const key = clusterKey(cluster);
  const cached = _cache.get(key);
  if (cached) return Promise.resolve(cached);

  let probePromise = _probePromises.get(key);
  if (!probePromise) {
    probePromise = runProbe(key)
      .then(result => {
        _cache.set(key, result);
        return result;
      })
      .catch((): StrimziApiVersions => {
        // Clear the promise so the next call will retry the probe.
        _probePromises.delete(key);
        // Return a safe default without caching so future retries are possible.
        return { ready: true, installed: true, kafka: 'v1beta2', core: 'v1beta2' };
      });
    _probePromises.set(key, probePromise);
  }
  return probePromise;
}

/**
 * Returns the cached versions for the given cluster (or the current cluster)
 * synchronously. Returns PENDING_VERSIONS (ready: false) before the probe
 * for that cluster completes.
 */
export function getStrimziApiVersions(cluster?: string | null): StrimziApiVersions {
  return _cache.get(clusterKey(cluster)) ?? PENDING_VERSIONS;
}

/** Clears the cache. Useful in tests. */
export function _resetStrimziApiVersionCache(): void {
  _cache.clear();
  _probePromises.clear();
}
