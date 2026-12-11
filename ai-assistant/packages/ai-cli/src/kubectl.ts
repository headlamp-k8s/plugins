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

import { tool } from '@langchain/core/tools';
import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { z } from 'zod';

/** Allowed HTTP methods for read-only mode. */
const READ_ONLY_METHODS = new Set(['GET']);
/** All allowed HTTP methods when write access is enabled. */
const ALL_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']);

export interface KubectlToolOptions {
  /**
   * When true (the default), only GET requests are permitted.
   * POST, PUT, PATCH, and DELETE are rejected before reaching kubectl.
   */
  readOnly?: boolean;
}

/**
 * Creates a LangChain tool that executes kubectl commands.
 * Uses the Kubernetes API request interface (url + method) for compatibility
 * with the same tool name used in the Headlamp UI, so the LLM's tool-calling
 * behaviour is identical.
 *
 * By default the tool is **read-only** — only GET requests are allowed.
 * Pass `{ readOnly: false }` to enable mutating operations.
 */
export function createKubectlTool(options: KubectlToolOptions = {}) {
  const { readOnly = true } = options;
  const allowedMethods = readOnly ? READ_ONLY_METHODS : ALL_METHODS;

  const methodList = [...allowedMethods].join(', ');
  const description = readOnly
    ? `Make read-only GET requests to the Kubernetes API server to inspect resources.
Use standard Kubernetes API URL paths like /api/v1/pods or /api/v1/namespaces/default/pods/my-pod.
Query parameters such as ?labelSelector=app=nginx or ?limit=100 are supported.
Only GET is supported. Mutating operations are not permitted.`
    : `Make requests to the Kubernetes API server to fetch, create, update or delete resources.
Use standard Kubernetes API URL paths like /api/v1/pods or /api/v1/namespaces/default/pods/my-pod.
Query parameters such as ?labelSelector=app=nginx or ?limit=100 are supported.
Supported methods: ${methodList}.
PATCH applies a JSON patch (strategic merge, falling back to JSON merge patch for custom resources) to a single object, so use an object path without a query string, e.g. /api/v1/namespaces/default/pods/my-pod, with a body like {"metadata":{"labels":{"env":"prod"}}}.`;

  return tool(
    async ({ url, method, body }) => {
      const m = method.toUpperCase();
      let clusterScoped: boolean | undefined;
      const run = (patchType: 'strategic' | 'merge') => {
        let patchDirectory: string | undefined;
        try {
          let patchFile: string | undefined;
          if (m === 'PATCH') {
            patchDirectory = mkdtempSync(join(tmpdir(), 'headlamp-ai-patch-'));
            patchFile = join(patchDirectory, 'patch.json');
            writeFileSync(patchFile, body ?? '', { encoding: 'utf-8', mode: 0o600 });
          }
          const { args, input } = buildKubectlArgs(
            url,
            method,
            body,
            allowedMethods,
            patchType,
            patchFile,
            clusterScoped
          );
          return execFileSync('kubectl', args, {
            encoding: 'utf-8',
            timeout: 30_000,
            maxBuffer: 4 * 1024 * 1024,
            input,
          });
        } finally {
          if (patchDirectory) rmSync(patchDirectory, { recursive: true, force: true });
        }
      };
      try {
        if (m === 'PATCH' && !url.includes('?') && allowedMethods.has(m)) {
          const parsed = parsePatchPath(url);
          if (!parsed.namespace && !CLUSTER_SCOPED_RESOURCES.has(parsed.plural)) {
            clusterScoped = isClusterScopedViaDiscovery(parsed.discoveryPath, parsed.plural);
          }
        }
        try {
          return run('strategic');
        } catch (err: unknown) {
          // Custom resources reject strategic merge patches; retry as a JSON merge patch,
          // matching the Headlamp UI's behaviour.
          const stderr = String((err as { stderr?: unknown }).stderr ?? '');
          if (method.toUpperCase() === 'PATCH' && shouldRetryPatchAsMerge(stderr)) {
            return run('merge');
          }
          throw err;
        }
      } catch (err: unknown) {
        const commandError = err as Error & { stderr?: unknown; stdout?: unknown };
        const stderr = commandError.stderr ? String(commandError.stderr).trim() : '';
        const stdout = commandError.stdout ? String(commandError.stdout).trim() : '';
        return JSON.stringify({
          error: true,
          message: stderr || commandError.message,
          output: stdout,
        });
      }
    },
    {
      name: 'kubernetes_api_request',
      description,
      schema: z.object({
        url: z
          .string()
          .describe(
            'Kubernetes API URL path, e.g. /api/v1/pods or /api/v1/namespaces/default/pods?labelSelector=app=nginx'
          ),
        method: z.string().describe(`HTTP method: ${methodList}`),
        body: z.string().optional().describe('Optional JSON request body for POST/PUT/PATCH'),
      }),
    }
  );
}

/**
 * Converts a Kubernetes API URL + method into kubectl arguments.
 * Uses `kubectl get --raw` for GET and the appropriate raw verb for mutations.
 */
export function buildKubectlArgs(
  url: string,
  method: string,
  body?: string,
  allowedMethods: Set<string> = ALL_METHODS,
  patchType: 'strategic' | 'merge' = 'strategic',
  patchFile = '/dev/stdin',
  clusterScoped?: boolean
): { args: string[]; input?: string } {
  // Validate the URL is a Kubernetes API path, not a flag injection attempt.
  // kubectl --raw expects a path like /api/v1/pods — reject anything that
  // doesn't start with '/' to prevent argument injection (e.g. '--kubeconfig=...').
  if (!url.startsWith('/')) {
    throw new Error(`Invalid API path: must start with "/", got "${url}"`);
  }
  // Reject paths with characters that could be used for injection or path traversal.
  // Query parameters (?, =, &, +, !, (), comma) are permitted after the path.
  if (!/^\/[a-zA-Z0-9\/_.:@%~-]+(\?[a-zA-Z0-9\/_.:@%~=&+!(),-]*)?$/.test(url)) {
    throw new Error(
      'Invalid API path: contains disallowed characters. Path must match /[a-zA-Z0-9/_.:@%~-]+(\\?[a-zA-Z0-9/_.:@%~=&+!(),-]*)?'
    );
  }

  const m = method.toUpperCase();

  if (!allowedMethods.has(m)) {
    throw new Error(
      `Method ${m} is not allowed. Permitted methods: ${[...allowedMethods].join(', ')}`
    );
  }

  if (m === 'GET') {
    return { args: ['get', '--raw', url] };
  }

  if (m === 'POST') {
    return { args: ['create', '--raw', url, '-f', '-'], input: body };
  }

  if (m === 'PUT') {
    return { args: ['replace', '--raw', url, '-f', '-'], input: body };
  }

  if (m === 'DELETE') {
    return { args: ['delete', '--raw', url] };
  }

  if (m === 'PATCH') {
    // `kubectl patch` has no --raw flag, so translate the API path into the
    // resource, name, namespace and subresource arguments it expects.
    if (url.includes('?')) {
      throw new Error('Invalid API path: PATCH URLs must not include a query string');
    }
    if (!body || !body.trim()) {
      throw new Error('PATCH requires a JSON patch body');
    }
    try {
      JSON.parse(body);
    } catch {
      throw new Error('PATCH body must be valid JSON');
    }
    const target = parsePatchTarget(url, clusterScoped);
    const args = ['patch', target.resource, target.name];
    if (target.namespace) args.push('--namespace', target.namespace);
    if (target.subresource) args.push('--subresource', target.subresource);
    args.push('--type', patchType, '--patch-file', patchFile, '-o', 'json');
    return { args };
  }

  throw new Error(`Unsupported HTTP method: ${method}`);
}

/** A single path segment must not start with "-" so it can never be read as a kubectl flag. */
const SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:@-]*$/;

/** Resources known to be cluster-scoped; unknown resources require a namespace. */
const CLUSTER_SCOPED_RESOURCES = new Set([
  'apiservices',
  'certificatesigningrequests',
  'clusterrolebindings',
  'clusterroles',
  'componentstatuses',
  'customresourcedefinitions',
  'flowschemas',
  'mutatingwebhookconfigurations',
  'namespaces',
  'nodes',
  'persistentvolumes',
  'priorityclasses',
  'prioritylevelconfigurations',
  'runtimeclasses',
  'selfsubjectreviews',
  'storageclasses',
  'validatingwebhookconfigurations',
  'volumeattachments',
]);

/** Namespace subresources that share the `/namespaces/<name>/<segment>` shape. */
const NAMESPACE_SUBRESOURCES = new Set(['status', 'finalize']);

interface PatchTarget {
  resource: string;
  name: string;
  namespace?: string;
  subresource?: string;
}

interface PatchPath {
  group: string;
  version: string;
  plural: string;
  name: string;
  namespace?: string;
  subresource?: string;
  discoveryPath: string;
}

/**
 * Parses and validates the structural segments of a Kubernetes API object path.
 */
function parsePatchPath(url: string): PatchPath {
  const segments = url.split('/').filter(Boolean);
  let group = '';
  let version: string | undefined;
  let rest: string[];

  if (segments[0] === 'api') {
    version = segments[1];
    rest = segments.slice(2);
  } else if (segments[0] === 'apis') {
    group = segments[1] ?? '';
    version = segments[2];
    rest = segments.slice(3);
  } else {
    throw new Error(
      'Invalid PATCH path: expected /api/<version>/... or /apis/<group>/<version>/...'
    );
  }

  let namespace: string | undefined;
  const isNamespaceObject =
    rest[0] === 'namespaces' &&
    (rest.length === 2 || (rest.length === 3 && NAMESPACE_SUBRESOURCES.has(rest[2])));
  if (rest[0] === 'namespaces' && rest.length >= 3 && !isNamespaceObject) {
    namespace = rest[1];
    rest = rest.slice(2);
  }

  const [plural, name, subresource, ...extra] = rest;
  if (!version || !plural || !name || extra.length > 0 || (segments[0] === 'apis' && !group)) {
    throw new Error(
      'Invalid PATCH path: must identify a single object, e.g. /api/v1/namespaces/<ns>/pods/<name>'
    );
  }
  for (const part of [group, version, plural, name, namespace, subresource]) {
    if (part !== undefined && part !== '' && !SEGMENT_PATTERN.test(part)) {
      throw new Error(`Invalid PATCH path: unsupported segment "${part}"`);
    }
  }

  return {
    group,
    version,
    plural,
    name,
    namespace,
    subresource,
    discoveryPath: group ? `/apis/${group}/${version}` : `/api/${version}`,
  };
}

/**
 * Queries the Kubernetes API discovery endpoint for the group/version to determine
 * whether the given resource plural is cluster-scoped (`namespaced: false`).
 */
function isClusterScopedViaDiscovery(discoveryPath: string, plural: string): boolean {
  try {
    const raw = execFileSync('kubectl', ['get', '--raw', discoveryPath], {
      encoding: 'utf-8',
      timeout: 30_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const parsed = JSON.parse(raw) as {
      resources?: Array<{ name?: string; namespaced?: boolean }>;
    };
    const match = parsed.resources?.find(resource => resource.name === plural);
    return match?.namespaced === false;
  } catch {
    return false;
  }
}

/**
 * Splits a Kubernetes API object path into the arguments `kubectl patch` needs.
 *
 * Supports `/api/v1/[namespaces/<ns>/]<plural>/<name>[/<subresource>]` and
 * `/apis/<group>/<version>/[namespaces/<ns>/]<plural>/<name>[/<subresource>]`.
 */
function parsePatchTarget(url: string, clusterScoped?: boolean): PatchTarget {
  const { group, version, plural, name, namespace, subresource } = parsePatchPath(url);
  const isClusterScoped = clusterScoped ?? CLUSTER_SCOPED_RESOURCES.has(plural);
  if (!namespace && !isClusterScoped) {
    throw new Error(
      'Invalid PATCH path: namespaced resources require an explicit /namespaces/<namespace>/ segment'
    );
  }

  return {
    resource: group ? `${plural}.${version}.${group}` : plural,
    name,
    namespace,
    subresource,
  };
}

/**
 * Detects the kubectl error raised when a resource (typically a custom resource)
 * does not accept strategic merge patches, so the call can be retried as a merge patch.
 */
export function shouldRetryPatchAsMerge(stderr: string): boolean {
  return /UnsupportedMediaType|strategic merge patch/i.test(stderr);
}
