import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PUPPETEER_TESTED_VERSION = '25.18.1';
export const SUITE_LABEL_KEY = 'suite';
export const SUITE_LABEL_VALUE = 'nrc-ux-scale';
export const SUITE_SELECTOR = `${SUITE_LABEL_KEY}=${SUITE_LABEL_VALUE}`;

/**
 * Requires an explicit CLUSTER_CONTEXT environment variable so benchmark scripts
 * never default silently to an unintended cluster context.
 *
 * @returns {string} Trimmed kubeconfig context name.
 */
export function requireClusterContext() {
  const ctx = process.env.CLUSTER_CONTEXT?.trim();
  if (!ctx) {
    console.error(
      'Error: CLUSTER_CONTEXT environment variable is required (e.g. export CLUSTER_CONTEXT=kind-nrc-ux).'
    );
    process.exit(1);
  }
  return ctx;
}

/**
 * Resolves the filesystem directory containing a module from its `import.meta.url`,
 * properly decoding percent-encoded spaces and non-ASCII characters.
 *
 * @param {string} metaUrl Caller module `import.meta.url`.
 * @returns {string} Decoded filesystem directory path.
 */
export function resolveScriptDir(metaUrl) {
  return path.dirname(fileURLToPath(metaUrl));
}

/**
 * Resolves the optional Puppeteer benchmark dependency from the plugin root.
 *
 * @param {string} metaUrl Caller module `import.meta.url`.
 * @returns {import('puppeteer')} Loaded Puppeteer module.
 */
export function loadPuppeteer(metaUrl) {
  const scriptDir = resolveScriptDir(metaUrl);
  const pluginRoot = path.resolve(scriptDir, '..', '..');
  const require = createRequire(path.join(pluginRoot, 'package.json'));
  try {
    return require('puppeteer');
  } catch (err) {
    console.error(
      `Error: optional benchmark dependency "puppeteer" is not installed (${err.message}).\n` +
        `Install without modifying package.json via:\n  npm install --no-save puppeteer@${PUPPETEER_TESTED_VERSION}`
    );
    process.exit(1);
  }
}

/**
 * Injects `suite: nrc-ux-scale` directly into a Node YAML template under `metadata.labels`
 * before `kubectl apply`, so interrupted worker creation leaves labeled Nodes.
 *
 * @param {string} yamlDoc Kubernetes Node YAML document.
 * @returns {string} YAML document containing the benchmark suite label.
 */
export function injectSuiteLabelIntoNodeYaml(yamlDoc) {
  const lines = yamlDoc.split(/\r?\n/);
  const eol = yamlDoc.includes('\r\n') ? '\r\n' : '\n';
  let inMetadata = false;
  let metadataIndent = '';
  let labelsLineIdx = -1;
  let labelChildIndent = '';
  let hasSuiteLabel = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^metadata:\s*$/.test(line)) {
      inMetadata = true;
      metadataIndent = '  ';
      continue;
    }
    if (!inMetadata) continue;
    if (/^\S/.test(line) && line.trim() !== '') {
      break;
    }
    const labelsMatch = line.match(/^(\s+)labels:\s*$/);
    if (labelsMatch) {
      labelsLineIdx = i;
      metadataIndent = labelsMatch[1];
      const nextLine = lines[i + 1] ?? '';
      const childMatch = nextLine.match(/^(\s+)\S/);
      labelChildIndent =
        childMatch && childMatch[1].length > metadataIndent.length
          ? childMatch[1]
          : `${metadataIndent}  `;
      continue;
    }
    if (labelsLineIdx >= 0) {
      if (new RegExp(`^${metadataIndent}\\S`).test(line)) {
        break;
      }
      if (new RegExp(`^${labelChildIndent}${SUITE_LABEL_KEY}:`).test(line)) {
        hasSuiteLabel = true;
        break;
      }
    }
  }

  if (hasSuiteLabel) return yamlDoc;
  if (labelsLineIdx >= 0) {
    lines.splice(
      labelsLineIdx + 1,
      0,
      `${labelChildIndent}${SUITE_LABEL_KEY}: ${SUITE_LABEL_VALUE}`
    );
    return lines.join(eol);
  }
  const metaIdx = lines.findIndex(line => /^metadata:\s*$/.test(line));
  if (metaIdx >= 0) {
    lines.splice(metaIdx + 1, 0, `  labels:`, `    ${SUITE_LABEL_KEY}: ${SUITE_LABEL_VALUE}`);
  }
  return lines.join(eol);
}

function trackedResourcePath(kind, clusterContext) {
  const safeCtx = clusterContext.replace(/[^A-Za-z0-9._-]/g, '_');
  return path.join(os.tmpdir(), `nrc-ux-scale-${kind}-${safeCtx}.json`);
}

function readTrackedUids(kind, fieldName, clusterContext) {
  const filePath = trackedResourcePath(kind, clusterContext);
  if (!fs.existsSync(filePath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const rawMap = parsed[fieldName];
    if (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) {
      const out = {};
      for (const [k, v] of Object.entries(rawMap)) {
        if (typeof k === 'string' && typeof v === 'string' && v) {
          out[k] = v;
        }
      }
      return out;
    }
    return {};
  } catch {
    return {};
  }
}

function recordTrackedUids(kind, fieldName, clusterContext, uidMap) {
  const merged = { ...readTrackedUids(kind, fieldName, clusterContext), ...uidMap };
  const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(
    trackedResourcePath(kind, clusterContext),
    JSON.stringify({ context: clusterContext, [fieldName]: sorted }, null, 2) + '\n'
  );
}

function clearTrackedUids(kind, clusterContext) {
  const filePath = trackedResourcePath(kind, clusterContext);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

/**
 * Returns the per-context file path used to record benchmark-owned KWOK worker UIDs.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @returns {string} Path to JSON state file in the OS temp directory.
 */
export function trackedWorkersPath(clusterContext) {
  return trackedResourcePath('workers', clusterContext);
}

/**
 * Reads previously recorded `{ workerName: uid }` entries for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @returns {Record<string, string>} Map of worker node name to recorded Kubernetes UID.
 */
export function readTrackedWorkerUids(clusterContext) {
  return readTrackedUids('workers', 'workerUids', clusterContext);
}

/**
 * Persists the merged `{ workerName: uid }` ownership map for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @param {Record<string, string>} uidMap Worker node name -> Kubernetes UID entries to merge.
 */
export function recordTrackedWorkerUids(clusterContext, uidMap) {
  recordTrackedUids('workers', 'workerUids', clusterContext, uidMap);
}

/**
 * Removes the recorded worker state file for a context once cleanup finishes.
 *
 * @param {string} clusterContext Kubeconfig context name.
 */
export function clearTrackedWorkers(clusterContext) {
  clearTrackedUids('workers', clusterContext);
}

/**
 * Reads previously recorded `{ ruleName: uid }` entries for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @returns {Record<string, string>} Map of rule name to recorded Kubernetes UID.
 */
export function readTrackedRuleUids(clusterContext) {
  return readTrackedUids('rules', 'ruleUids', clusterContext);
}

/**
 * Persists the merged `{ ruleName: uid }` ownership map for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @param {Record<string, string>} uidMap Rule name -> Kubernetes UID entries to merge.
 */
export function recordTrackedRuleUids(clusterContext, uidMap) {
  recordTrackedUids('rules', 'ruleUids', clusterContext, uidMap);
}

/**
 * Removes the recorded rule state file for a context once cleanup finishes.
 *
 * @param {string} clusterContext Kubeconfig context name.
 */
export function clearTrackedRules(clusterContext) {
  clearTrackedUids('rules', clusterContext);
}

/**
 * Reads previously recorded `{ evalName: uid }` entries for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @returns {Record<string, string>} Map of evaluation name to recorded Kubernetes UID.
 */
export function readTrackedEvalUids(clusterContext) {
  return readTrackedUids('evals', 'evalUids', clusterContext);
}

/**
 * Persists the merged `{ evalName: uid }` ownership map for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @param {Record<string, string>} uidMap Evaluation name -> Kubernetes UID entries to merge.
 */
export function recordTrackedEvalUids(clusterContext, uidMap) {
  recordTrackedUids('evals', 'evalUids', clusterContext, uidMap);
}

/**
 * Removes the recorded evaluation state file for a context once cleanup finishes.
 *
 * @param {string} clusterContext Kubeconfig context name.
 */
export function clearTrackedEvals(clusterContext) {
  clearTrackedUids('evals', clusterContext);
}

/**
 * Parses one or more concatenated JSON objects (or a Kubernetes List object)
 * emitted by `kubectl create -f - -o json` and extracts `{ name: uid }`.
 *
 * @param {string} rawOutput Raw stdout from `kubectl ... -o json`.
 * @param {{ allowPartial?: boolean }} [options] Parser options (`allowPartial` ignores trailing truncated output on error).
 * @returns {Record<string, string>} Map of resource metadata.name to metadata.uid.
 */
export function extractCreatedUids(rawOutput, { allowPartial = false } = {}) {
  const uidMap = {};
  if (!rawOutput) return uidMap;

  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < rawOutput.length; i++) {
    const ch = rawOutput[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}') {
      if (depth > 0) {
        depth--;
        if (depth === 0 && start >= 0) {
          const parsed = JSON.parse(rawOutput.slice(start, i + 1));
          const items = Array.isArray(parsed.items) ? parsed.items : [parsed];
          for (const obj of items) {
            const name = obj?.metadata?.name;
            const uid = obj?.metadata?.uid;
            if (name && uid) {
              uidMap[name] = uid;
            }
          }
          start = -1;
        }
      }
    }
  }

  if (depth !== 0 && !allowPartial) {
    throw new Error('Incomplete JSON object in kubectl create output');
  }
  return uidMap;
}

/**
 * Checks whether a Kubernetes resource is labeled as benchmark-owned and matches
 * its recorded UID when tracked.
 *
 * @param {any} resource Kubernetes resource object.
 * @param {Record<string, string>} trackedUids Recorded `{ name: uid }` ownership map.
 * @param {boolean} [requireRecordedUid=false] Require an entry in `trackedUids` when true.
 * @returns {boolean} True when ownership checks pass.
 */
export function isOwnedSuiteResource(resource, trackedUids, requireRecordedUid = false) {
  if (resource?.metadata?.labels?.[SUITE_LABEL_KEY] !== SUITE_LABEL_VALUE) {
    return false;
  }
  const name = resource?.metadata?.name;
  const uid = resource?.metadata?.uid;
  const recordedUid = name ? trackedUids[name] : undefined;
  if (requireRecordedUid) {
    return Boolean(recordedUid && uid && uid === recordedUid);
  }
  if (recordedUid && uid && uid !== recordedUid) {
    return false;
  }
  return true;
}

/**
 * Checks whether a NodeReadinessEvaluation belongs to the current benchmark run,
 * either because its `spec.nodeName` targets a verified benchmark-owned worker
 * or because it matches a locally recorded evaluation UID with the suite label.
 *
 * @param {any} evaluation NodeReadinessEvaluation Kubernetes object.
 * @param {Set<string>} ownedWorkerNameSet Verified benchmark-owned worker node names.
 * @param {Record<string, string>} trackedEvalUids Recorded `{ evalName: uid }` ownership map.
 * @returns {boolean} True when the evaluation belongs to this benchmark run.
 */
export function isOwnedEvaluation(evaluation, ownedWorkerNameSet, trackedEvalUids) {
  const boundNode = evaluation?.spec?.nodeName;
  if (boundNode && ownedWorkerNameSet.has(boundNode)) {
    return true;
  }
  return isOwnedSuiteResource(evaluation, trackedEvalUids, true);
}

/**
 * Checks whether a NodeReadinessEvaluation matches the expected aggregate state
 * and contains every expected unique rule with matching ruleStatus and taintStatus.
 *
 * @param {any} evaluation NodeReadinessEvaluation Kubernetes object.
 * @param {'Available' | 'NotAvailable'} expectedState Expected evaluation state.
 * @param {string[]} expectedRuleNames Unique expected rule names.
 * @returns {boolean} True when state, rule count, exact names, and statuses all match.
 */
export function isEvaluationComplete(evaluation, expectedState, expectedRuleNames) {
  if (!evaluation || evaluation.status?.state !== expectedState) {
    return false;
  }
  const wantRuleStatus = expectedState === 'Available' ? 'Satisfied' : 'Unsatisfied';
  const wantTaintStatus = expectedState === 'Available' ? 'Absent' : 'Present';
  const expectedRuleSet = new Set(expectedRuleNames);
  const rules = evaluation.status?.rules ?? [];
  if (rules.length !== expectedRuleSet.size) {
    return false;
  }

  const matched = new Set();
  for (const r of rules) {
    if (
      !expectedRuleSet.has(r.ruleName) ||
      r.ruleStatus !== wantRuleStatus ||
      r.taintStatus !== wantTaintStatus
    ) {
      return false;
    }
    matched.add(r.ruleName);
  }
  return matched.size === expectedRuleSet.size;
}
