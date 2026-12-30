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

/**
 * Label KubeVela puts on resources it creates for an Application, set to the
 * Application's name.
 */
export const APP_NAME_LABEL = 'app.oam.dev/name';
/** Annotation that pins an Application to a named version. */
const PUBLISH_VERSION_ANNOTATION = 'app.oam.dev/publishVersion';
/** Annotation with the KubeVela version that wrote a revision. */
const KUBEVELA_VERSION_ANNOTATION = 'oam.dev/kubevela-version';

/** A policy entry in an Application spec. */
type Policy = { name?: string; type: string; properties?: unknown };

/**
 * The ApplicationRevision resource as returned by the API.
 *
 * @see https://github.com/kubevela/kubevela/blob/master/apis/core.oam.dev/v1beta1/applicationrevision_types.go
 */
export interface KubeVelaApplicationRevision extends KubeObjectInterface {
  spec?: {
    /** The Application as it was when this revision was written. */
    application?: {
      spec?: KubeVelaApplication['spec'] & {
        components?: (ApplicationComponent & { properties?: unknown })[];
        policies?: Policy[];
      };
    };
    /** ComponentDefinitions the Application used, by name. */
    componentDefinitions?: Record<string, unknown>;
    /** TraitDefinitions the Application used, by name. */
    traitDefinitions?: Record<string, unknown>;
    /** PolicyDefinitions the Application used, by name. */
    policyDefinitions?: Record<string, unknown>;
    /** WorkflowStepDefinitions the Application used, by name. */
    workflowStepDefinitions?: Record<string, unknown>;
    /**
     * Set when the spec is stored compressed: the type ("zstd" or "gzip") and
     * the base64 compressed JSON of the other spec fields.
     */
    compression?: { type?: string; data?: string };
  };
  status?: {
    /** Whether the Application was applied successfully with this revision. */
    succeeded?: boolean;
    /** The workflow run recorded for this revision. */
    workflow?: { status?: string; message?: string; finished?: boolean };
  };
}

/** The ApplicationRevision spec after decompression. */
export type RevisionFields = Omit<NonNullable<KubeVelaApplicationRevision['spec']>, 'compression'>;

/** How an item differs between two revisions. */
export type ChangeType = 'added' | 'removed' | 'changed';

/** One difference between two revisions of an Application. */
export interface RevisionChange {
  /** Which part of the Application spec changed. */
  part: 'Component' | 'Policy' | 'Workflow';
  /** Name of the component or policy, or "workflow". */
  name: string;
  /** Whether the item was added, removed or changed. */
  change: ChangeType;
  /**
   * What changed inside a changed item, such as "trait scaler added"; empty
   * for added and removed items.
   */
  details: string[];
}

/**
 * Returns the revision number from the `-v<N>` suffix KubeVela adds to
 * revision names.
 *
 * @param revision - The ApplicationRevision.
 * @returns The revision number, or 0 if the name has no such suffix.
 */
export function getRevisionNumber(revision: KubeVelaApplicationRevision): number {
  const match = /-v(\d+)$/.exec(revision.metadata.name);
  return match ? Number(match[1]) : 0;
}

/**
 * Returns the `app.oam.dev/publishVersion` annotation of a revision.
 *
 * @param revision - The ApplicationRevision.
 * @returns The publish version, or an empty string when it is not set.
 */
export function getPublishVersion(revision: KubeVelaApplicationRevision): string {
  return revision.metadata.annotations?.[PUBLISH_VERSION_ANNOTATION] ?? '';
}

/**
 * Returns the KubeVela version that wrote a revision, from the
 * `oam.dev/kubevela-version` annotation.
 *
 * @param revision - The ApplicationRevision.
 * @returns The version, or an empty string when it is not set.
 */
export function getKubeVelaVersion(revision: KubeVelaApplicationRevision): string {
  return revision.metadata.annotations?.[KUBEVELA_VERSION_ANNOTATION] ?? '';
}

/**
 * Returns how a revision's spec is compressed.
 *
 * @param revision - The ApplicationRevision.
 * @returns "zstd" or "gzip", or an empty string when it is not compressed.
 */
export function getCompressionType(revision: KubeVelaApplicationRevision): string {
  return revision.spec?.compression?.type ?? '';
}

/**
 * Returns the revisions of one Application, newest first.
 *
 * @param revisions - Revisions to pick from, usually all revisions in the
 *   Application's namespace.
 * @param appName - The Application name, matched against the
 *   `app.oam.dev/name` label.
 * @returns The matching revisions, sorted by revision number, highest first.
 */
export function getRevisionsOfApplication<T extends KubeVelaApplicationRevision>(
  revisions: T[],
  appName: string
): T[] {
  return revisions
    .filter(revision => revision.metadata.labels?.[APP_NAME_LABEL] === appName)
    .sort((a, b) => getRevisionNumber(b) - getRevisionNumber(a));
}

/**
 * Returns the newest revision of the same Application that is older than
 * the given one. KubeVela keeps only a few revisions, so this may skip
 * numbers that were already deleted.
 *
 * @param revisions - Revisions to search.
 * @param current - The revision to compare against.
 * @returns The previous kept revision, or undefined if there is none.
 */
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

/**
 * Lists the names of the definitions recorded in a revision, grouped by
 * kind.
 *
 * @param spec - The decompressed revision spec.
 * @returns One entry per kind that has at least one definition, with the
 *   kind label and the definition names.
 */
export function getDefinitionNames(spec: RevisionFields) {
  return [
    { kind: 'Component', names: Object.keys(spec.componentDefinitions ?? {}) },
    { kind: 'Trait', names: Object.keys(spec.traitDefinitions ?? {}) },
    { kind: 'Policy', names: Object.keys(spec.policyDefinitions ?? {}) },
    { kind: 'Workflow Step', names: Object.keys(spec.workflowStepDefinitions ?? {}) },
  ].filter(group => group.names.length > 0);
}

/**
 * Serializes a value to JSON with object keys sorted and undefined values
 * dropped, so equal values always give the same string.
 *
 * @param value - The value to serialize.
 * @returns The JSON string.
 */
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

/**
 * Compares two values by content, ignoring object key order.
 *
 * @param a - The first value.
 * @param b - The second value.
 * @returns True if both values serialize to the same JSON.
 */
function isSame(a: unknown, b: unknown): boolean {
  return stableJson(a) === stableJson(b);
}

/**
 * Describes how a component changed between two revisions: its type, its
 * properties, and each trait added, changed or removed.
 *
 * @param before - The component in the older revision.
 * @param after - The component in the newer revision.
 * @returns One line per change.
 */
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

/**
 * Compares two lists of named items and reports the items that were
 * added, removed or changed.
 *
 * @param part - The part of the spec the items belong to.
 * @param before - Items in the older revision.
 * @param after - Items in the newer revision.
 * @param nameOf - Returns the name used to match an item across revisions.
 * @param detailsOf - Describes what changed in an item present in both.
 * @returns The changes, added and changed items first, then removed ones.
 */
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

/**
 * Compares the Application spec stored in two revisions: components and
 * policies by name, and the workflow as a whole.
 *
 * @param previous - The decompressed spec of the older revision.
 * @param current - The decompressed spec of the newer revision.
 * @returns The changes; empty when the specs are the same.
 */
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
