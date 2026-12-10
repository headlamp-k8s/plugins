/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {
  KubeContainerProbe,
  KubeObject,
  type KubeObjectInterface,
} from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import {
  annNumOrClear,
  annStrOrClear,
  type AutoscalingParams,
  type AutoscalingPatchBody,
  buildAutoscalingPatch,
  specNumOrClear,
} from './autoscalingPatch';
import type { Condition } from './common';
import { buildKServiceBaseObject } from './kserviceBaseObject';

export { annNumOrClear, annStrOrClear, specNumOrClear };

export type Traffic = {
  percent?: number;
  revisionName?: string;
  latestRevision?: boolean;
  configurationName?: string;
  tag?: string;
  url?: string;
};

export interface KServiceResource extends KubeObjectInterface {
  spec: {
    traffic?: Traffic[];
    template: {
      metadata?: {
        annotations?: Record<string, string>;
        labels?: Record<string, string>;
        finalizers?: string[];
        name?: string;
        namespace?: string;
      };
      spec: {
        containerConcurrency?: number;
        containers: Array<{
          name?: string;
          image: string;
          args?: string[];
          command?: string[];
          env?: Array<{
            name: string;
            value?: string;
          }>;
          envFrom?: Array<{
            configMapRef?: { name?: string; optional?: boolean };
            secretRef?: { name?: string; optional?: boolean };
            prefix?: string;
          }>;
          imagePullPolicy?: string;
          readinessProbe?: KubeContainerProbe;
          livenessProbe?: KubeContainerProbe;
          ports: Array<{
            containerPort: number;
            name?: string;
            protocol?: string;
          }>;
          resources?: {
            limits?: Record<string, string>;
            requests?: Record<string, string>;
          };
        }>;
        imagePullSecrets?: Array<{ name?: string }>;
        nodeSelector?: Record<string, string>;
        topologySpreadConstraints?: Array<{
          maxSkew: number;
          topologyKey: string;
          whenUnsatisfiable: string;
          labelSelector?: {
            matchLabels?: Record<string, string>;
          };
        }>;
        serviceAccountName?: string;
        timeoutSeconds?: number;
        idleTimeoutSeconds?: number;
        responseStartTimeoutSeconds?: number;
      };
    };
  };
  status?: {
    url?: string;
    address?: {
      url?: string;
      name?: string;
      audience?: string;
      CACerts?: string;
    };
    annotations?: Record<string, string>;
    latestCreatedRevisionName?: string;
    latestReadyRevisionName?: string;
    observedGeneration?: number;
    conditions?: Condition[];
    traffic?: Traffic[];
  };
}

export class KService extends KubeObject<KServiceResource> {
  static kind = 'Service';
  static apiName = 'services';
  static apiVersion = 'serving.knative.dev/v1';
  static isNamespaced = true;

  static get detailsRoute(): string {
    return '/knative/services/:namespace/:name';
  }

  static get listRoute(): string {
    return '/knative/services';
  }

  /**
   * Builds the merge patch that saves autoscaling settings on a Knative Service.
   *
   * @param params - The settings to save.
   * @returns The patch, or null when every setting is left out.
   */
  static buildAutoscalingPatch(params: AutoscalingParams): AutoscalingPatchBody | null {
    return buildAutoscalingPatch(params);
  }

  static getBaseObject(): KServiceResource {
    return buildKServiceBaseObject(super.getBaseObject() as KubeObjectInterface);
  }

  get metadata() {
    return this.jsonData.metadata;
  }

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status;
  }

  get url(): string | undefined {
    return this.status?.url || this.status?.address?.url;
  }

  get isReady(): boolean {
    return this.status?.conditions?.find(c => c.type === 'Ready')?.status === 'True';
  }
}
