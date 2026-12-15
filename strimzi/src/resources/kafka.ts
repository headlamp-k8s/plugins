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
import { kafkaReplicasText } from '../utils/nodePool';
import { StrimziStatus } from './common';

/**
 * Kafka custom resource spec. Doc also defines clusterCa, clientsCa, cruiseControl,
 * kafkaExporter, maintenanceTimeWindows; we type only the fields used by the plugin.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaSpec-reference
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaClusterSpec-reference
 */
export interface KafkaSpec {
  kafka: {
    version?: string;
    replicas?: number;
    listeners: Array<{
      name: string;
      port: number;
      type: string;
      tls: boolean;
    }>;
    config?: Record<string, unknown>;
    storage: {
      type: string;
      size?: string;
      deleteClaim?: boolean;
    };
    metadataVersion?: string;
  };
  zookeeper?: {
    replicas: number;
    storage: {
      type: string;
      size?: string;
      deleteClaim?: boolean;
    };
  };
  entityOperator?: {
    topicOperator?: Record<string, unknown>;
    userOperator?: Record<string, unknown>;
  };
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-Kafka-reference
 */
export interface KafkaStatus extends StrimziStatus {
  kafkaNodePools?: Array<{ name: string }>;
}

export interface KafkaInterface extends KubeObjectInterface {
  spec: KafkaSpec;
  status?: KafkaStatus;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-Kafka-reference
 */
export class Kafka extends KubeObject<KafkaInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'Kafka';
  static apiName = 'kafkas';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/kafkas/:namespace/:name';
  }

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status || {};
  }

  get readyStatus(): string | undefined {
    return this.status?.conditions?.find((c: { type: string }) => c.type === 'Ready')?.status;
  }

  get clusterMode(): 'KRaft' | 'ZooKeeper' {
    return this.spec?.zookeeper ? 'ZooKeeper' : 'KRaft';
  }

  get kafkaVersion(): string {
    return this.spec?.kafka?.version || 'N/A';
  }

  get kafkaReplicas(): number | undefined {
    return this.spec?.kafka?.replicas;
  }

  get zookeeperReplicas(): number | undefined {
    return this.spec?.zookeeper?.replicas;
  }

  get nodePoolNames(): string[] {
    return (this.status?.kafkaNodePools ?? []).map(pool => pool.name);
  }

  get replicasDisplay(): string {
    return kafkaReplicasText(this.zookeeperReplicas, this.kafkaReplicas, this.nodePoolNames.length);
  }
}
