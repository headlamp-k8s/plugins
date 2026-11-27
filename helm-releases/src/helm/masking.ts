/*
 * Copyright 2026 The Kubernetes Authors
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

/**
 * Hides what looks like a credential before values or manifests are displayed.
 *
 * This is a display courtesy, not an access control: whoever sees a release can already read the
 * Secret Helm stores it in. It keeps passwords off the screen until the user asks for them.
 */
import { isMap, isScalar, isSeq, parseAllDocuments, Scalar } from 'yaml';
import { isPlainObject, ValuesMap } from './release';

export const MASK = '********';

const SENSITIVE_KEY =
  /pass(word|wd|phrase)|secret|token|credential|authorization|htpasswd|connection[-_.]?string|(private|api|access|signing|encryption|license|ssh|master|shared)[-_.]?key/i;

/** Keys that point to a secret (its name, its path...) rather than hold one. */
const REFERENCE_KEY =
  /^existing|pullsecrets?$|(names?|refs?|paths?|files?|dirs?|enabled|type|annotations|labels)$/i;

/** Private keys and URLs carrying credentials are sensitive whatever the key they sit under. */
const SENSITIVE_VALUE =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i;

/**
 * Plain YAML keywords: booleans and null carry no secret, and masking them would only hide the
 * structure. Quoted, the same words are strings and may well be a password.
 */
const KEYWORD_VALUE = /^(true|false|null|~)$/i;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key) && !REFERENCE_KEY.test(key);
}

/**
 * Values come from JSON: booleans and null keep their own type, so any non-empty string may be a
 * secret, including `"false"`.
 */
function isMaskableScalar(value: unknown): boolean {
  if (typeof value === 'string') return value !== '';
  return typeof value === 'number' || typeof value === 'bigint';
}

export interface MaskResult<T> {
  value: T;
  /** Number of values replaced by the mask. */
  hidden: number;
}

interface Counter {
  hidden: number;
}

/** Masks every scalar found below a sensitive key. */
function maskEverything(value: unknown, counter: Counter): unknown {
  if (Array.isArray(value)) return value.map(item => maskEverything(item, counter));
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, maskEverything(entry, counter)])
    );
  }
  if (!isMaskableScalar(value)) return value;
  counter.hidden += 1;
  return MASK;
}

/** `{ name: DB_PASSWORD, value: ... }`, the usual shape of an environment variable. */
function isSensitiveVariable(entry: Record<string, unknown>): boolean {
  return typeof entry.name === 'string' && 'value' in entry && SENSITIVE_KEY.test(entry.name);
}

function maskNode(value: unknown, counter: Counter): unknown {
  if (Array.isArray(value)) return value.map(item => maskNode(item, counter));
  if (isPlainObject(value)) {
    const sensitiveVariable = isSensitiveVariable(value);
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        (sensitiveVariable && key === 'value') || isSensitiveKey(key)
          ? maskEverything(entry, counter)
          : maskNode(entry, counter),
      ])
    );
  }
  if (typeof value === 'string' && SENSITIVE_VALUE.test(value)) {
    counter.hidden += 1;
    return MASK;
  }
  return value;
}

/**
 * Returns a copy of Helm values where everything below a sensitive key is masked, along with the
 * values that are credentials by themselves.
 */
export function maskValues(values: ValuesMap): MaskResult<ValuesMap> {
  const counter: Counter = { hidden: 0 };
  return { value: maskNode(values, counter) as ValuesMap, hidden: counter.hidden };
}

/** The manifest could not be parsed, so nothing guarantees that its secrets are hidden. */
export class ManifestMaskError extends Error {
  constructor() {
    super('The manifest could not be parsed to hide its sensitive values.');
    this.name = 'ManifestMaskError';
  }
}

/**
 * The manifest is parsed with the failsafe schema, where every scalar is a string: only an
 * unquoted keyword is a boolean or a null.
 */
function isPlainKeyword(node: Scalar): boolean {
  return node.type === 'PLAIN' && typeof node.value === 'string' && KEYWORD_VALUE.test(node.value);
}

/**
 * Masks every scalar below a node.
 *
 * @param keepKeywords - Leaves the plain booleans and nulls visible. The content of a Secret is
 *   always a string, so nothing in it is exempted.
 */
function maskYamlEverything(node: unknown, counter: Counter, keepKeywords: boolean): void {
  if (isScalar(node)) {
    if (isMaskableScalar(node.value) && !(keepKeywords && isPlainKeyword(node))) {
      node.value = MASK;
      // A block scalar would otherwise keep its multi-line style.
      node.type = 'PLAIN';
      counter.hidden += 1;
    }
  } else if (isMap(node)) {
    node.items.forEach(pair => maskYamlEverything(pair.value, counter, keepKeywords));
  } else if (isSeq(node)) {
    node.items.forEach(item => maskYamlEverything(item, counter, keepKeywords));
  }
}

function scalarText(node: unknown): string | undefined {
  return isScalar(node) && typeof node.value === 'string' ? node.value : undefined;
}

/**
 * Masks a Kubernetes resource in place. A rendered manifest names many things after secrets
 * (volumes, references, RBAC rules): only the direct value of a sensitive key is hidden, plus the
 * whole content of the Secret resources, at whatever depth they sit.
 */
function maskYamlNode(node: unknown, counter: Counter): void {
  if (isScalar(node)) {
    if (typeof node.value === 'string' && SENSITIVE_VALUE.test(node.value)) {
      maskYamlEverything(node, counter, false);
    }
    return;
  }
  if (isSeq(node)) {
    node.items.forEach(item => maskYamlNode(item, counter));
    return;
  }
  if (!isMap(node)) return;

  // A Secret is not always a document of its own: a `kind: List` holds some in its items.
  const isSecretResource = scalarText(node.get('kind', true)) === 'Secret';
  const variableName = scalarText(node.get('name', true));
  const sensitiveVariable = variableName !== undefined && SENSITIVE_KEY.test(variableName);

  for (const pair of node.items) {
    const key = scalarText(pair.key) ?? '';
    if (isSecretResource && (key === 'data' || key === 'stringData')) {
      maskYamlEverything(pair.value, counter, false);
    } else if (sensitiveVariable && key === 'value') {
      maskYamlEverything(pair.value, counter, true);
    } else if (isSensitiveKey(key) && isScalar(pair.value)) {
      maskYamlEverything(pair.value, counter, true);
    } else {
      maskYamlNode(pair.value, counter);
    }
  }
}

/**
 * Returns the rendered manifest with its sensitive values masked.
 *
 * The manifest is parsed without interpreting its scalars, so everything that is not masked is
 * printed as Helm rendered it, comments included.
 *
 * @throws ManifestMaskError when the manifest is not valid YAML: it must not be shown as is.
 */
export function maskManifest(manifest: string): MaskResult<string> {
  const counter: Counter = { hidden: 0 };
  const rendered: string[] = [];

  try {
    for (const document of parseAllDocuments(manifest, { schema: 'failsafe' })) {
      if (document.errors.length > 0) throw new ManifestMaskError();
      const root = document.contents;
      if (root === null) continue;
      maskYamlNode(root, counter);
      document.directives = undefined;
      rendered.push(document.toString({ lineWidth: 0 }));
    }
  } catch {
    throw new ManifestMaskError();
  }

  return { value: rendered.join('---\n'), hidden: counter.hidden };
}
