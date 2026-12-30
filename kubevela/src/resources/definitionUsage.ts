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

import type { KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import type { KubeVelaApplication, SpecStep } from './applicationStatus';

/** The four kinds of KubeVela definitions. */
export type DefinitionType = 'component' | 'trait' | 'policy' | 'workflowstep';

/** Namespace of definitions that every namespace can use. */
export const SYSTEM_DEFINITION_NAMESPACE = 'vela-system';

/** Annotation with a definition's description. */
const DESCRIPTION_ANNOTATION = 'definition.oam.dev/description';
/** Annotation with a definition's short alias. */
const ALIAS_ANNOTATION = 'definition.oam.dev/alias';
/** Annotation that groups workflow step definitions into categories. */
const CATEGORY_ANNOTATION = 'custom.definition.oam.dev/category';

/**
 * A ComponentDefinition, TraitDefinition, PolicyDefinition or
 * WorkflowStepDefinition as returned by the API. Each kind uses only some
 * of the spec fields.
 *
 * @see https://kubevela.io/docs/platform-engineers/oam/x-definition
 */
export interface KubeVelaDefinition extends KubeObjectInterface {
  spec?: {
    /** ComponentDefinition only: the workload the component creates. */
    workload?: { type?: string; definition?: { apiVersion?: string; kind?: string } };
    /** TraitDefinition only: workloads the trait can be attached to. */
    appliesToWorkloads?: string[];
    /** TraitDefinition only: traits that cannot be used together with this one. */
    conflictsWith?: string[];
    /** TraitDefinition only: whether changing the trait restarts the pods. */
    podDisruptive?: boolean;
    /**
     * TraitDefinition only: when the trait is applied relative to the
     * component, such as "PreDispatch" or "PostDispatch".
     */
    stage?: string;
    /** The definition's implementation, usually a CUE template. */
    schematic?: { cue?: { template?: string }; [kind: string]: unknown };
  };
  status?: {
    conditions?: { type: string; status: string; reason?: string; message?: string }[];
    /** The newest DefinitionRevision. */
    latestRevision?: { name: string; revision: number; revisionHash?: string };
  };
}

/**
 * Returns the description of a definition.
 *
 * @param definition - The definition.
 * @returns The `definition.oam.dev/description` annotation, or an empty
 *   string.
 */
export function getDescription(definition: KubeVelaDefinition): string {
  return definition.metadata.annotations?.[DESCRIPTION_ANNOTATION] ?? '';
}

/**
 * Returns the alias of a definition.
 *
 * @param definition - The definition.
 * @returns The `definition.oam.dev/alias` annotation, or an empty string.
 */
export function getAlias(definition: KubeVelaDefinition): string {
  return definition.metadata.annotations?.[ALIAS_ANNOTATION] ?? '';
}

/**
 * Returns the category of a definition.
 *
 * @param definition - The definition.
 * @returns The `custom.definition.oam.dev/category` annotation, or an
 *   empty string.
 */
export function getCategory(definition: KubeVelaDefinition): string {
  return definition.metadata.annotations?.[CATEGORY_ANNOTATION] ?? '';
}

/**
 * Returns the workload a ComponentDefinition creates.
 *
 * @param definition - The definition.
 * @returns The kind and apiVersion, such as "Deployment apps/v1", else the
 *   workload type, else an empty string.
 */
export function getWorkload(definition: KubeVelaDefinition): string {
  const workload = definition.spec?.workload;
  if (workload?.definition?.kind) {
    return [workload.definition.kind, workload.definition.apiVersion].filter(Boolean).join(' ');
  }
  return workload?.type ?? '';
}

/**
 * Returns how a definition is written.
 *
 * @param definition - The definition.
 * @returns The schematic keys, such as "cue", joined with commas.
 */
export function getSchematicKind(definition: KubeVelaDefinition): string {
  return Object.keys(definition.spec?.schematic ?? {}).join(', ');
}

/**
 * Removes the "@version" suffix from a definition reference.
 *
 * @param type - A reference such as "webservice@v1".
 * @returns The definition name, such as "webservice".
 */
function withoutVersion(type: string): string {
  return type.split('@')[0];
}

/**
 * Collects the step types of a workflow, including sub-steps.
 *
 * @param steps - Steps from the workflow spec.
 * @returns The step types.
 */
function stepTypes(steps: SpecStep[]): string[] {
  return steps.flatMap(step => [step.type, ...stepTypes(step.subSteps ?? [])]);
}

/**
 * Returns the definitions of one kind that an Application refers to.
 *
 * @param app - The Application.
 * @param type - The definition kind.
 * @returns The definition names, without "@version" suffixes.
 */
export function getUsedTypes(app: KubeVelaApplication, type: DefinitionType): Set<string> {
  const components = app.spec?.components ?? [];
  let types: string[] = [];
  switch (type) {
    case 'component':
      types = components.map(component => component.type);
      break;
    case 'trait':
      types = components.flatMap(component => (component.traits ?? []).map(trait => trait.type));
      break;
    case 'policy':
      types = (app.spec?.policies ?? []).map(policy => policy.type);
      break;
    case 'workflowstep':
      types = stepTypes(app.spec?.workflow?.steps ?? []);
      break;
  }
  return new Set(types.filter(Boolean).map(withoutVersion));
}

/**
 * Returns the Applications that use a definition. Like KubeVela, an
 * Application uses the definition in its own namespace first and falls
 * back to the one in vela-system, so a vela-system definition is not
 * counted for namespaces that have their own copy.
 *
 * @param definition - The definition.
 * @param type - The definition kind.
 * @param apps - Applications to check.
 * @param sameTypeDefinitions - All definitions of the same kind, used to
 *   find namespaces with their own copy.
 * @returns The Applications that use the definition.
 */
export function getApplicationsUsingDefinition(
  definition: KubeVelaDefinition,
  type: DefinitionType,
  apps: KubeVelaApplication[],
  sameTypeDefinitions: KubeVelaDefinition[]
): KubeVelaApplication[] {
  const { name, namespace } = definition.metadata;
  const isSystem = namespace === SYSTEM_DEFINITION_NAMESPACE;
  const namespacesWithOwnCopy = new Set(
    sameTypeDefinitions
      .filter(other => other.metadata.name === name)
      .map(other => other.metadata.namespace)
  );

  return apps.filter(app => {
    const appNamespace = app.metadata.namespace;
    const resolvesHere =
      appNamespace === namespace || (isSystem && !namespacesWithOwnCopy.has(appNamespace));
    return resolvesHere && getUsedTypes(app, type).has(name);
  });
}
