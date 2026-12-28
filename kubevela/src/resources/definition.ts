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
import {
  DefinitionType,
  getAlias,
  getCategory,
  getDescription,
  getSchematicKind,
  getWorkload,
  KubeVelaDefinition,
} from './definitionUsage';

class Definition extends KubeObject<KubeVelaDefinition> {
  static apiVersion = 'core.oam.dev/v1beta1';
  static isNamespaced = true;

  get spec(): NonNullable<KubeVelaDefinition['spec']> {
    return this.jsonData.spec ?? {};
  }

  get status(): NonNullable<KubeVelaDefinition['status']> {
    return this.jsonData.status ?? {};
  }

  get description(): string {
    return getDescription(this.jsonData);
  }

  get alias(): string {
    return getAlias(this.jsonData);
  }

  get category(): string {
    return getCategory(this.jsonData);
  }

  get workload(): string {
    return getWorkload(this.jsonData);
  }

  get schematicKind(): string {
    return getSchematicKind(this.jsonData);
  }
}

export class ComponentDefinition extends Definition {
  static kind = 'ComponentDefinition';
  static apiName = 'componentdefinitions';

  static get detailsRoute() {
    return 'kubevela-componentdefinition';
  }
}

export class TraitDefinition extends Definition {
  static kind = 'TraitDefinition';
  static apiName = 'traitdefinitions';

  static get detailsRoute() {
    return 'kubevela-traitdefinition';
  }
}

export class PolicyDefinition extends Definition {
  static kind = 'PolicyDefinition';
  static apiName = 'policydefinitions';

  static get detailsRoute() {
    return 'kubevela-policydefinition';
  }
}

export class WorkflowStepDefinition extends Definition {
  static kind = 'WorkflowStepDefinition';
  static apiName = 'workflowstepdefinitions';

  static get detailsRoute() {
    return 'kubevela-workflowstepdefinition';
  }
}

export type DefinitionClass =
  | typeof ComponentDefinition
  | typeof TraitDefinition
  | typeof PolicyDefinition
  | typeof WorkflowStepDefinition;

export interface DefinitionKind {
  type: DefinitionType;
  label: string;
  path: string;
  resourceClass: DefinitionClass;
}

export const DEFINITION_KINDS: DefinitionKind[] = [
  {
    type: 'component',
    label: 'Components',
    path: 'components',
    resourceClass: ComponentDefinition,
  },
  { type: 'trait', label: 'Traits', path: 'traits', resourceClass: TraitDefinition },
  { type: 'policy', label: 'Policies', path: 'policies', resourceClass: PolicyDefinition },
  {
    type: 'workflowstep',
    label: 'Workflow Steps',
    path: 'workflowsteps',
    resourceClass: WorkflowStepDefinition,
  },
];
