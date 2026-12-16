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
 * Shared types and helpers for Strimzi CRD resources.
 * Used by Kafka, KafkaTopic, KafkaUser and topology components.
 */

/**
 * Status structure common to Strimzi CRDs (conditions, observedGeneration, listeners, etc.).
 * Matches Condition schema and ListenerStatus (host/port in addresses).
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-KafkaStatus-reference
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-Condition-reference
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-ListenerStatus-reference
 */
export interface StrimziStatus {
  conditions?: Array<{
    type: string;
    status: string;
    lastTransitionTime?: string;
    reason?: string;
    message?: string;
  }>;
  observedGeneration?: number;
  listeners?: Array<{
    /** Listener name (preferred). `type` is deprecated in favor of `name`. */
    name?: string;
    type?: string;
    addresses: Array<{ host: string; port: number }>;
    bootstrapServers?: string;
  }>;
  clusterId?: string;
}
