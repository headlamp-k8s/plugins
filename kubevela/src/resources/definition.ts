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

/**
 * Shared base for the four KubeVela definition kinds
 * (`core.oam.dev/v1beta1`). A definition is a CUE-based building block that
 * Applications refer to by name.
 *
 * @see https://kubevela.io/docs/getting-started/definition
 */
class Definition extends KubeObject<KubeVelaDefinition> {
  static apiVersion = 'core.oam.dev/v1beta1';
  static isNamespaced = true;

  /** The definition spec, or an empty object when it is missing. */
  get spec(): NonNullable<KubeVelaDefinition['spec']> {
    return this.jsonData.spec ?? {};
  }

  /** The definition status, or an empty object when it is missing. */
  get status(): NonNullable<KubeVelaDefinition['status']> {
    return this.jsonData.status ?? {};
  }

  /** The `definition.oam.dev/description` annotation, or an empty string. */
  get description(): string {
    return getDescription(this.jsonData);
  }

  /** The `definition.oam.dev/alias` annotation, or an empty string. */
  get alias(): string {
    return getAlias(this.jsonData);
  }

  /**
   * The `custom.definition.oam.dev/category` annotation, or an empty string.
   * Only workflow step definitions set it.
   */
  get category(): string {
    return getCategory(this.jsonData);
  }

  /**
   * The workload a ComponentDefinition creates, such as
   * "Deployment apps/v1", or an empty string.
   */
  get workload(): string {
    return getWorkload(this.jsonData);
  }

  /** How the definition is written, such as "cue". */
  get schematicKind(): string {
    return getSchematicKind(this.jsonData);
  }
}

/** A ComponentDefinition: a component type such as "webservice". */
export class ComponentDefinition extends Definition {
  static kind = 'ComponentDefinition';
  static apiName = 'componentdefinitions';

  /** Name of the plugin route that shows one ComponentDefinition. */
  static get detailsRoute() {
    return 'kubevela-componentdefinition';
  }
}

/** A TraitDefinition: a trait type such as "scaler". */
export class TraitDefinition extends Definition {
  static kind = 'TraitDefinition';
  static apiName = 'traitdefinitions';

  /** Name of the plugin route that shows one TraitDefinition. */
  static get detailsRoute() {
    return 'kubevela-traitdefinition';
  }
}

/** A PolicyDefinition: a policy type such as "topology". */
export class PolicyDefinition extends Definition {
  static kind = 'PolicyDefinition';
  static apiName = 'policydefinitions';

  /** Name of the plugin route that shows one PolicyDefinition. */
  static get detailsRoute() {
    return 'kubevela-policydefinition';
  }
}

/** A WorkflowStepDefinition: a workflow step type such as "deploy". */
export class WorkflowStepDefinition extends Definition {
  static kind = 'WorkflowStepDefinition';
  static apiName = 'workflowstepdefinitions';

  /** Name of the plugin route that shows one WorkflowStepDefinition. */
  static get detailsRoute() {
    return 'kubevela-workflowstepdefinition';
  }
}

/** Any of the four definition classes. */
export type DefinitionClass =
  | typeof ComponentDefinition
  | typeof TraitDefinition
  | typeof PolicyDefinition
  | typeof WorkflowStepDefinition;

/** One tab of the Definitions page. */
export interface DefinitionKind {
  /** The definition type. */
  type: DefinitionType;
  /** Tab label. */
  label: string;
  /** Value of the `type` URL query parameter that selects the tab. */
  path: string;
  /** Class used to list and fetch the definitions. */
  resourceClass: DefinitionClass;
}

/** The Definitions page tabs, in display order. */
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
