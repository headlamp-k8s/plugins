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
import type { ApplicationComponent, KubeVelaApplication } from './applicationStatus';

export const APP_NAME_LABEL = 'app.oam.dev/name';
const PUBLISH_VERSION_ANNOTATION = 'app.oam.dev/publishVersion';
const KUBEVELA_VERSION_ANNOTATION = 'oam.dev/kubevela-version';

type Policy = { name?: string; type: string; properties?: unknown };

export interface KubeVelaApplicationRevision extends KubeObjectInterface {
  spec?: {
    application?: {
      spec?: KubeVelaApplication['spec'] & {
        components?: (ApplicationComponent & { properties?: unknown })[];
        policies?: Policy[];
      };
    };
    componentDefinitions?: Record<string, unknown>;
    traitDefinitions?: Record<string, unknown>;
    policyDefinitions?: Record<string, unknown>;
    workflowStepDefinitions?: Record<string, unknown>;
    compression?: { type?: string; data?: string };
  };
  status?: {
    succeeded?: boolean;
    workflow?: { status?: string; message?: string; finished?: boolean };
  };
}

export type RevisionFields = Omit<NonNullable<KubeVelaApplicationRevision['spec']>, 'compression'>;

export type ChangeType = 'added' | 'removed' | 'changed';

export interface RevisionChange {
  part: 'Component' | 'Policy' | 'Workflow';
  name: string;
  change: ChangeType;
  details: string[];
}

export function getRevisionNumber(revision: KubeVelaApplicationRevision): number {
  const match = /-v(\d+)$/.exec(revision.metadata.name);
  return match ? Number(match[1]) : 0;
}

export function getPublishVersion(revision: KubeVelaApplicationRevision): string {
  return revision.metadata.annotations?.[PUBLISH_VERSION_ANNOTATION] ?? '';
}

export function getKubeVelaVersion(revision: KubeVelaApplicationRevision): string {
  return revision.metadata.annotations?.[KUBEVELA_VERSION_ANNOTATION] ?? '';
}

export function getCompressionType(revision: KubeVelaApplicationRevision): string {
  return revision.spec?.compression?.type ?? '';
}

export function getRevisionsOfApplication<T extends KubeVelaApplicationRevision>(
  revisions: T[],
  appName: string
): T[] {
  return revisions
    .filter(revision => revision.metadata.labels?.[APP_NAME_LABEL] === appName)
    .sort((a, b) => getRevisionNumber(b) - getRevisionNumber(a));
}

export function getPreviousRevision<T extends KubeVelaApplicationRevision>(
  revisions: T[],
  current: KubeVelaApplicationRevision
): T | undefined {
  const appName = current.metadata.labels?.[APP_NAME_LABEL] ?? '';
  const number = getRevisionNumber(current);
  return getRevisionsOfApplication(revisions, appName).find(
    revision => getRevisionNumber(revision) < number
  );
}

export function getDefinitionNames(spec: RevisionFields) {
  return [
    { kind: 'Component', names: Object.keys(spec.componentDefinitions ?? {}) },
    { kind: 'Trait', names: Object.keys(spec.traitDefinitions ?? {}) },
    { kind: 'Policy', names: Object.keys(spec.policyDefinitions ?? {}) },
    { kind: 'Workflow Step', names: Object.keys(spec.workflowStepDefinitions ?? {}) },
  ].filter(group => group.names.length > 0);
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries
      .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function isSame(a: unknown, b: unknown): boolean {
  return stableJson(a) === stableJson(b);
}

function componentDetails(
  before: ApplicationComponent & { properties?: unknown },
  after: ApplicationComponent & { properties?: unknown }
): string[] {
  const details: string[] = [];
  if (before.type !== after.type) {
    details.push(`type ${before.type} → ${after.type}`);
  }
  if (!isSame(before.properties, after.properties)) {
    details.push('properties changed');
  }
  const beforeTraits = new Map((before.traits ?? []).map(trait => [trait.type, trait]));
  const afterTraits = new Map((after.traits ?? []).map(trait => [trait.type, trait]));
  afterTraits.forEach((trait, type) => {
    if (!beforeTraits.has(type)) {
      details.push(`trait ${type} added`);
    } else if (!isSame(beforeTraits.get(type), trait)) {
      details.push(`trait ${type} changed`);
    }
  });
  beforeTraits.forEach((_, type) => {
    if (!afterTraits.has(type)) {
      details.push(`trait ${type} removed`);
    }
  });
  return details;
}

function diffByName<T>(
  part: RevisionChange['part'],
  before: T[],
  after: T[],
  nameOf: (item: T) => string,
  detailsOf: (a: T, b: T) => string[]
): RevisionChange[] {
  const beforeByName = new Map(before.map(item => [nameOf(item), item]));
  const afterByName = new Map(after.map(item => [nameOf(item), item]));
  const changes: RevisionChange[] = [];
  afterByName.forEach((item, name) => {
    const old = beforeByName.get(name);
    if (!old) {
      changes.push({ part, name, change: 'added', details: [] });
    } else if (!isSame(old, item)) {
      changes.push({ part, name, change: 'changed', details: detailsOf(old, item) });
    }
  });
  beforeByName.forEach((_, name) => {
    if (!afterByName.has(name)) {
      changes.push({ part, name, change: 'removed', details: [] });
    }
  });
  return changes;
}

export function getRevisionChanges(
  previous: RevisionFields,
  current: RevisionFields
): RevisionChange[] {
  const before = previous.application?.spec ?? {};
  const after = current.application?.spec ?? {};
  const changes = [
    ...diffByName(
      'Component',
      before.components ?? [],
      after.components ?? [],
      component => component.name,
      componentDetails
    ),
    ...diffByName(
      'Policy',
      before.policies ?? [],
      after.policies ?? [],
      policy => policy.name || policy.type,
      (a, b) => (a.type !== b.type ? [`type ${a.type} → ${b.type}`] : ['properties changed'])
    ),
  ];
  if (!isSame(before.workflow, after.workflow)) {
    changes.push({ part: 'Workflow', name: 'workflow', change: 'changed', details: [] });
  }
  return changes;
}
