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

import { KubeObject } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { KubeVelaApplication } from './applicationStatus';

/**
 * A KubeVela Application (`core.oam.dev/v1beta1`): the components, traits,
 * policies and workflow that KubeVela deploys as one unit.
 *
 * @see https://kubevela.io/docs/getting-started/core-concept
 */
export class Application extends KubeObject<KubeVelaApplication> {
  static kind = 'Application';
  static apiName = 'applications';
  static apiVersion = 'core.oam.dev/v1beta1';
  static isNamespaced = true;

  /** Name of the plugin route that shows one Application. */
  static get detailsRoute() {
    return 'kubevela-application';
  }

  /** The Application spec, or an empty object when it is missing. */
  get spec(): KubeVelaApplication['spec'] {
    return this.jsonData.spec ?? {};
  }

  /** The Application status, or an empty object before KubeVela reports one. */
  get status(): NonNullable<KubeVelaApplication['status']> {
    return this.jsonData.status ?? {};
  }

  /**
   * The application phase from `status.status`, such as "running" or
   * "workflowFailed", or an empty string when it is not set.
   */
  get phase(): string {
    return this.status.status ?? '';
  }
}
