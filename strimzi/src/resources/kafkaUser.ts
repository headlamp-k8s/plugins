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
import { StrimziStatus } from './common';

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUserSpec-reference
 */
export interface KafkaUserSpec {
  authentication: {
    type: string;
  };
  authorization?: {
    type: string;
    acls?: Array<{
      /** ACL rule type: allow or deny. Default is allow. */
      type?: 'allow' | 'deny';
      resource: {
        type: string;
        name?: string;
        patternType?: string;
      };
      operations?: string[];
      host?: string;
    }>;
  };
  quotas?: {
    producerByteRate?: number;
    consumerByteRate?: number;
    requestPercentage?: number;
  };
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUser-reference
 */
export interface KafkaUserInterface extends KubeObjectInterface {
  spec: KafkaUserSpec;
  status?: StrimziStatus;
}

/**
 * Payload for creating a KafkaUser (POST). Server adds metadata.creationTimestamp, metadata.uid.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUser-reference
 */
export interface CreateKafkaUserPayload {
  apiVersion: string;
  kind: string;
  metadata: {
    name: string;
    namespace: string;
    labels?: Record<string, string>;
  };
  spec: KafkaUserSpec;
}

/**
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaUser-reference
 */
export class KafkaUser extends KubeObject<KafkaUserInterface> {
  static apiVersion = ['kafka.strimzi.io/v1', 'kafka.strimzi.io/v1beta2'];
  static kind = 'KafkaUser';
  static apiName = 'kafkausers';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/strimzi/users/:namespace/:name';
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

  get authenticationType(): string {
    return this.spec?.authentication?.type ?? '';
  }

  get authorizationType(): string {
    return this.spec?.authorization?.type ?? 'None';
  }
}
