import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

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
 * Resolves the optional Puppeteer benchmark dependency from the plugin root.
 *
 * @param {string} metaUrl Caller module `import.meta.url`.
 * @returns {import('puppeteer')} Loaded Puppeteer module.
 */
export function loadPuppeteer(metaUrl) {
  const scriptDir = path.dirname(new URL(metaUrl).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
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

/**
 * Returns the per-context file path used to record benchmark-owned KWOK worker UIDs.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @returns {string} Path to JSON state file in the OS temp directory.
 */
export function trackedWorkersPath(clusterContext) {
  const safeCtx = clusterContext.replace(/[^A-Za-z0-9._-]/g, '_');
  return path.join(os.tmpdir(), `nrc-ux-scale-workers-${safeCtx}.json`);
}

/**
 * Reads previously recorded `{ workerName: uid }` entries for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @returns {Record<string, string>} Map of worker node name to recorded Kubernetes UID.
 */
export function readTrackedWorkerUids(clusterContext) {
  const filePath = trackedWorkersPath(clusterContext);
  if (!fs.existsSync(filePath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (
      parsed.workerUids &&
      typeof parsed.workerUids === 'object' &&
      !Array.isArray(parsed.workerUids)
    ) {
      const out = {};
      for (const [k, v] of Object.entries(parsed.workerUids)) {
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

/**
 * Persists the merged `{ workerName: uid }` ownership map for a context.
 *
 * @param {string} clusterContext Kubeconfig context name.
 * @param {Record<string, string>} uidMap Worker node name -> Kubernetes UID entries to merge.
 */
export function recordTrackedWorkerUids(clusterContext, uidMap) {
  const merged = { ...readTrackedWorkerUids(clusterContext), ...uidMap };
  const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(
    trackedWorkersPath(clusterContext),
    JSON.stringify({ context: clusterContext, workerUids: sorted }, null, 2) + '\n'
  );
}

/**
 * Removes the recorded worker state file for a context once cleanup finishes.
 *
 * @param {string} clusterContext Kubeconfig context name.
 */
export function clearTrackedWorkers(clusterContext) {
  const filePath = trackedWorkersPath(clusterContext);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
