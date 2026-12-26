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

/** Port the bridge HTTP server listens on when spec.http.port is not set. */
export const DEFAULT_BRIDGE_PORT = 8080;

/** Strimzi runs one bridge pod when spec.replicas is not set. */
export const DEFAULT_BRIDGE_REPLICAS = 1;

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-Cors-reference
 */
export interface BridgeCors {
  allowedOrigins?: string[];
  allowedMethods?: string[];
}

export function bridgeHttpPort(http: { port?: number } | undefined): number {
  return http?.port ?? DEFAULT_BRIDGE_PORT;
}

/** Current and desired pods, for example "1/2". */
export function bridgeReplicasText(
  desired: number | undefined,
  current: number | undefined
): string {
  return `${current ?? 0}/${desired ?? DEFAULT_BRIDGE_REPLICAS}`;
}

export function bridgeAuthType(authentication: { type?: string } | undefined): string {
  return authentication?.type || 'none';
}

/** Allowed origins and methods on one line, or a dash when CORS is off. */
export function corsSummary(cors: BridgeCors | undefined): string {
  const origins = cors?.allowedOrigins ?? [];
  if (origins.length === 0) return '-';
  const methods = cors?.allowedMethods ?? [];
  return methods.length > 0 ? `${origins.join(', ')} (${methods.join(', ')})` : origins.join(', ');
}

export function bridgePodSelector(name: string): string {
  return `strimzi.io/cluster=${name},strimzi.io/kind=KafkaBridge`;
}

export function configRows(
  config: Record<string, unknown> | undefined
): Array<{ name: string; value: string }> {
  return Object.entries(config ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => ({
      name,
      value: typeof value === 'object' ? JSON.stringify(value) : String(value),
    }));
}

export function withDefaultReplicas<T extends { replicas?: number }>(spec: T): T {
  return { ...spec, replicas: spec.replicas ?? DEFAULT_BRIDGE_REPLICAS };
}

export function replicasPatch(replicas: number) {
  return { spec: { replicas } };
}

const BOOTSTRAP_SUFFIX = '-kafka-bootstrap';

/**
 * Finds the Strimzi Kafka cluster a bridge connects to from its bootstrap
 * servers, which point at the cluster's "<name>-kafka-bootstrap" service.
 */
export function bootstrapClusterRef(
  bootstrapServers: string | undefined,
  bridgeNamespace: string | undefined
): { name: string; namespace?: string } | undefined {
  for (const server of (bootstrapServers ?? '').split(',')) {
    const [service, namespace] = server.trim().split(':')[0].split('.');
    if (service.endsWith(BOOTSTRAP_SUFFIX) && service.length > BOOTSTRAP_SUFFIX.length) {
      return {
        name: service.slice(0, -BOOTSTRAP_SUFFIX.length),
        namespace: namespace || bridgeNamespace,
      };
    }
  }
  return undefined;
}
