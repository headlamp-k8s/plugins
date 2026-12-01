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
import { renderClusters } from './multiKueueConfigFormatters';

/**
 * Desired state of a Kueue MultiKueueConfig.
 *
 * @see https://kueue.sigs.k8s.io/docs/reference/kueue.v1beta2/#multikueueconfigspec
 */
export interface MultiKueueConfigSpec {
  /**
   * Worker cluster names, referencing MultiKueueCluster objects, tried in priority order.
   *
   * @see https://kueue.sigs.k8s.io/docs/reference/kueue.v1beta2/#multikueueconfigspec
   * @see https://kueue.sigs.k8s.io/docs/concepts/multikueue/
   */
  clusters: string[];
}

/**
 * Kubernetes MultiKueueConfig object returned by the Kueue API.
 *
 * @see https://kueue.sigs.k8s.io/docs/reference/kueue.v1beta2/#multikueueconfig
 */
export interface KubeMultiKueueConfig extends KubeObjectInterface {
  /**
   * Kubernetes object metadata for the MultiKueueConfig.
   *
   * @see https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.28/#objectmeta-v1-meta
   */
  metadata: KubeObjectInterface['metadata'];
  /**
   * MultiKueueConfig desired state.
   *
   * @see https://kueue.sigs.k8s.io/docs/reference/kueue.v1beta2/#multikueueconfigspec
   */
  spec: MultiKueueConfigSpec;
}

export class MultiKueueConfig extends KubeObject<KubeMultiKueueConfig> {
  static kind = 'MultiKueueConfig';
  static apiName = 'multikueueconfigs';
  static apiVersion = kueueApiVersions;
  static isNamespaced = false;

  static get detailsRoute() {
    return kueueRoutePaths.multiKueueConfigDetail;
  }

  get spec(): MultiKueueConfigSpec {
    return this.jsonData.spec ?? ({ clusters: [] } as MultiKueueConfigSpec);
  }

  get clusters() {
    return this.spec.clusters || [];
  }

  get clustersDisplay() {
    return renderClusters(this.clusters);
  }
}
