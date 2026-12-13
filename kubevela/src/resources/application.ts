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

export class Application extends KubeObject<KubeVelaApplication> {
  static kind = 'Application';
  static apiName = 'applications';
  static apiVersion = 'core.oam.dev/v1beta1';
  static isNamespaced = true;

  static get detailsRoute() {
    return 'kubevela-application';
  }

  get spec(): KubeVelaApplication['spec'] {
    return this.jsonData.spec ?? {};
  }

  get status(): NonNullable<KubeVelaApplication['status']> {
    return this.jsonData.status ?? {};
  }

  get phase(): string {
    return this.status.status ?? '';
  }
}
