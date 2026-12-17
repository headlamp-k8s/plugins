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

import type { KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import type { KnativeListRouteName } from '../../navigation';
import { ConditionedKnativeCustomResource, type ConditionedStatus } from './conditionedResource';
import { getServingLabel } from './resourceData';
import type { Container } from './revision';

interface KnativeConfigurationResource extends KubeObjectInterface {
  spec?: {
    template?: {
      metadata?: {
        annotations?: Record<string, string>;
        labels?: Record<string, string>;
      };
      spec?: {
        containerConcurrency?: number;
        timeoutSeconds?: number;
        containers?: Container[];
      };
    };
  };
  status?: ConditionedStatus & {
    latestCreatedRevisionName?: string;
    latestReadyRevisionName?: string;
  };
}

export class KnativeConfiguration extends ConditionedKnativeCustomResource<KnativeConfigurationResource> {
  static kind = 'Configuration';
  static apiName = 'configurations';
  static apiVersion = 'serving.knative.dev/v1';
  static isNamespaced = true;

  /**
   * The plugin route that shows one Configuration.
   *
   * @returns The route name.
   */
  static get detailsRoute(): string {
    return 'knativeConfigurationDetails';
  }

  /**
   * The plugin route that lists Configurations.
   *
   * @returns The route name.
   */
  static get listRoute(): KnativeListRouteName {
    return 'knativeConfigurations';
  }

  get parentService(): string | undefined {
    return getServingLabel(this.metadata, 'serving.knative.dev/service');
  }
}
