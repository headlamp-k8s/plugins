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
import { kueueApiVersions } from '../utils/kueueApi';
import { kueueRoutePaths } from '../utils/kueueRoutes';
import { renderDescription, renderPriorityValue } from './workloadPriorityClassFormatters';

/**
 * Kubernetes WorkloadPriorityClass object returned by the Kueue API.
 *
 * @see https://kueue.sigs.k8s.io/docs/concepts/workload_priority_class/
 * @see https://kueue.sigs.k8s.io/docs/reference/kueue.v1beta2/#workloadpriorityclass
 */
export interface KubeWorkloadPriorityClass extends KubeObjectInterface {
  /**
   * Kubernetes object metadata for the WorkloadPriorityClass.
   *
   * @see https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.28/#objectmeta-v1-meta
   */
  metadata: KubeObjectInterface['metadata'];
  /**
   * Numerical priority value. Higher value means higher priority.
   *
   * @see https://kueue.sigs.k8s.io/docs/concepts/workload_priority_class/
   */
  value?: number;
  /**
   * Human-readable description of the WorkloadPriorityClass.
   *
   * @see https://kueue.sigs.k8s.io/docs/concepts/workload_priority_class/
   */
  description?: string;
}

export class WorkloadPriorityClass extends KubeObject<KubeWorkloadPriorityClass> {
  static kind = 'WorkloadPriorityClass';
  static apiName = 'workloadpriorityclasses';
  static apiVersion = kueueApiVersions;
  static isNamespaced = false;

  static get detailsRoute() {
    return kueueRoutePaths.workloadPriorityClassDetail;
  }

  get value(): number {
    return this.jsonData.value ?? 0;
  }

  get valueDisplay() {
    return renderPriorityValue(this.jsonData.value);
  }

  get descriptionDisplay() {
    return renderDescription(this.jsonData.description);
  }
}
