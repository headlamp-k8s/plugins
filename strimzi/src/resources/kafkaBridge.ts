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

import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import {
  bridgeAuthType,
  bridgeHttpPort,
  type BridgeCors,
  DEFAULT_BRIDGE_REPLICAS,
  replicasPatch,
  withDefaultReplicas,
} from '../utils/bridge';
import { StrimziStatus } from './common';

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaBridgeStatus-reference
 */
export interface KafkaBridgeStatus extends StrimziStatus {
  /** HTTP address of the bridge service inside the cluster. */
  url?: string;
  /** Current number of bridge pods. */
  replicas?: number;
  labelSelector?: string;
}

/**
 * Doc also defines jvmOptions, logging, template, tracing and probes; only the
 * fields shown by the plugin are typed here.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaBridgeSpec-reference
 */
export interface KafkaBridgeSpec {
  replicas?: number;
  bootstrapServers: string;
  image?: string;
  http?: {
    port?: number;
    cors?: BridgeCors;
  };
  consumer?: {
    enabled?: boolean;
    timeoutSeconds?: number;
    config?: Record<string, unknown>;
  };
  producer?: {
    enabled?: boolean;
    config?: Record<string, unknown>;
  };
  adminClient?: {
    config?: Record<string, unknown>;
  };
  tls?: {
    trustedCertificates?: Array<{ secretName: string; certificate?: string; pattern?: string }>;
  };
  authentication?: {
    type: string;
    [key: string]: unknown;
  };
  resources?: {
    requests?: Record<string, string>;
    limits?: Record<string, string>;
  };
}

export interface KafkaBridgeInterface extends KubeObjectInterface {
  spec: KafkaBridgeSpec;
  status?: KafkaBridgeStatus;
}

/**
 * KafkaBridge runs the Strimzi HTTP bridge, which lets clients produce and
 * consume Kafka messages over HTTP.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaBridge-reference
 */
export class KafkaBridge extends KubeObject<KafkaBridgeInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaBridge';
  static apiName = 'kafkabridges';
  static isNamespaced = true;
  static isScalable = true;

  static get detailsRoute() {
    return '/strimzi/bridges/:namespace/:name';
  }

  /** Headlamp's Scale dialog reads spec.replicas, which Strimzi lets users leave unset. */
  get spec() {
    const spec = this.jsonData.spec;
    return spec && withDefaultReplicas(spec);
  }

  get status() {
    return this.jsonData.status || {};
  }

  get readyStatus(): string | undefined {
    return this.status?.conditions?.find((c: { type: string }) => c.type === 'Ready')?.status;
  }

  get bridgeUrl(): string | undefined {
    return this.status?.url;
  }

  get desiredReplicas(): number {
    return this.spec?.replicas ?? DEFAULT_BRIDGE_REPLICAS;
  }

  get currentReplicas(): number {
    return this.status?.replicas ?? 0;
  }

  get bootstrapServers(): string {
    return this.spec?.bootstrapServers ?? '';
  }

  get httpPort(): number {
    return bridgeHttpPort(this.spec?.http);
  }

  get authType(): string {
    return bridgeAuthType(this.spec?.authentication);
  }

  /**
   * Headlamp builds no scale endpoint for classes with more than one API
   * version, so the default scale() throws. Patch spec.replicas instead.
   */
  scale(numReplicas: number) {
    return this.patch(replicasPatch(numReplicas));
  }
}
