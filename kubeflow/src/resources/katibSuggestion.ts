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
import { KubeflowResourceCondition } from './common';

/**
 * Desired state declared on a Katib Suggestion resource.
 */
export interface KatibSuggestionSpec {
  requests?: number;
  algorithm?: {
    algorithmName?: string;
  };
  [key: string]: unknown;
}

/**
 * Observed status fields exposed by a Katib Suggestion resource.
 */
export interface KatibSuggestionStatus {
  conditions?: KubeflowResourceCondition[];
  suggestionCount?: number;
  [key: string]: unknown;
}

/**
 * Raw Katib Suggestion custom resource shape consumed by the UI.
 */
export interface KatibSuggestion extends KubeObjectInterface {
  spec?: KatibSuggestionSpec;
  status?: KatibSuggestionStatus;
}

/**
 * Headlamp resource class for the Katib Suggestion CRD (kubeflow.org/v1beta1).
 */
export class KatibSuggestionClass extends KubeObject<KatibSuggestion> {
  static apiVersion = 'kubeflow.org/v1beta1';
  static kind = 'Suggestion';
  static apiName = 'suggestions';
  static isNamespaced = true;

  static get detailsRoute() {
    return '/kubeflow/katib/suggestions/:namespace/:name';
  }

  get spec(): KatibSuggestionSpec {
    return this.jsonData.spec ?? {};
  }

  get status(): KatibSuggestionStatus {
    return this.jsonData.status ?? {};
  }

  get conditions(): KubeflowResourceCondition[] {
    return this.status.conditions ?? [];
  }

  get latestCondition(): KubeflowResourceCondition | null {
    return this.conditions[this.conditions.length - 1] ?? null;
  }
}
