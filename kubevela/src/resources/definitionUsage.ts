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

export type DefinitionType = 'component' | 'trait' | 'policy' | 'workflowstep';

export const SYSTEM_DEFINITION_NAMESPACE = 'vela-system';

const DESCRIPTION_ANNOTATION = 'definition.oam.dev/description';
const ALIAS_ANNOTATION = 'definition.oam.dev/alias';
const CATEGORY_ANNOTATION = 'custom.definition.oam.dev/category';

export interface KubeVelaDefinition extends KubeObjectInterface {
  spec?: {
    workload?: { type?: string; definition?: { apiVersion?: string; kind?: string } };
    appliesToWorkloads?: string[];
    conflictsWith?: string[];
    podDisruptive?: boolean;
    stage?: string;
    schematic?: { cue?: { template?: string }; [kind: string]: unknown };
  };
  status?: {
    conditions?: { type: string; status: string; reason?: string; message?: string }[];
    latestRevision?: { name: string; revision: number; revisionHash?: string };
  };
}

export function getDescription(definition: KubeVelaDefinition): string {
  return definition.metadata.annotations?.[DESCRIPTION_ANNOTATION] ?? '';
}

export function getAlias(definition: KubeVelaDefinition): string {
  return definition.metadata.annotations?.[ALIAS_ANNOTATION] ?? '';
}

export function getCategory(definition: KubeVelaDefinition): string {
  return definition.metadata.annotations?.[CATEGORY_ANNOTATION] ?? '';
}

export function getWorkload(definition: KubeVelaDefinition): string {
  const workload = definition.spec?.workload;
  if (workload?.definition?.kind) {
    return [workload.definition.kind, workload.definition.apiVersion].filter(Boolean).join(' ');
  }
  return workload?.type ?? '';
}

export function getSchematicKind(definition: KubeVelaDefinition): string {
  return Object.keys(definition.spec?.schematic ?? {}).join(', ');
}

function withoutVersion(type: string): string {
  return type.split('@')[0];
}

function stepTypes(steps: SpecStep[]): string[] {
  return steps.flatMap(step => [step.type, ...stepTypes(step.subSteps ?? [])]);
}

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
