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
import { formatNodeIds, NodePoolStorage, storageSummary } from '../utils/nodePool';
import { StrimziStatus } from './common';

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaNodePoolSpec-reference
 */
export interface KafkaNodePoolSpec {
  replicas: number;
  roles: string[];
  storage?: NodePoolStorage;
  resources?: { requests?: Record<string, string>; limits?: Record<string, string> };
  jvmOptions?: Record<string, unknown>;
  template?: Record<string, unknown>;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaNodePoolStatus-reference
 */
export interface KafkaNodePoolStatus extends StrimziStatus {
  nodeIds?: number[];
  roles?: string[];
  replicas?: number;
  labelSelector?: string;
}

export interface KafkaNodePoolInterface extends KubeObjectInterface {
  spec: KafkaNodePoolSpec;
  status?: KafkaNodePoolStatus;
}

/**
 * KafkaNodePool KubeObject. A pool is a group of Kafka nodes with the same
 * roles and storage, linked to its Kafka cluster by the `strimzi.io/cluster` label.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaNodePool-reference
 */
export class KafkaNodePool extends KubeObject<KafkaNodePoolInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaNodePool';
  static apiName = 'kafkanodepools';
  static isNamespaced = true;
  static isScalable = true;

  static get detailsRoute() {
    return '/strimzi/nodepools/:namespace/:name';
  }

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status || {};
  }

  get kafkaClusterName(): string {
    return this.jsonData?.metadata?.labels?.['strimzi.io/cluster'] ?? '';
  }

  get desiredReplicas(): number {
    return this.spec?.replicas ?? 0;
  }

  get roles(): string[] {
    return this.status?.roles ?? this.spec?.roles ?? [];
  }

  get nodeIds(): number[] {
    return this.status?.nodeIds ?? [];
  }

  get nodeIdsDisplay(): string {
    return formatNodeIds(this.nodeIds);
  }

  get storageDisplay(): string {
    return storageSummary(this.spec?.storage);
  }

  /**
   * Headlamp builds no scale endpoint for classes with more than one API
   * version, so the default scale() throws. Patch spec.replicas instead.
   */
  scale(numReplicas: number) {
    return this.patch({ spec: { replicas: numReplicas } });
  }
}
