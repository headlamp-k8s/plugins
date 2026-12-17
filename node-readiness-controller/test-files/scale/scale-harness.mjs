import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  clearTrackedEvals,
  clearTrackedRules,
  clearTrackedWorkers,
  extractCreatedUids,
  injectSuiteLabelIntoNodeYaml,
  isEvaluationComplete,
  isOwnedEvaluation,
  isOwnedSuiteResource,
  readTrackedEvalUids,
  readTrackedRuleUids,
  readTrackedWorkerUids,
  recordTrackedEvalUids,
  recordTrackedRuleUids,
  recordTrackedWorkerUids,
  requireClusterContext,
  SUITE_LABEL_KEY,
  SUITE_LABEL_VALUE,
  SUITE_SELECTOR,
} from './scale-common.mjs';

const execFileAsync = promisify(execFile);

/**
 * Verifies that a target worker node carries the benchmark suite label and matches
 * its locally recorded UID for the active cluster context.
 *
 * @param {string} nodeName Target Kubernetes Node name.
 * @param {{ clusterContext: string, kubectl: (args: string[], input?: string) => string }} deps Runtime dependencies.
 * @returns {any} Parsed Kubernetes Node object.
 */
export function requireOwnedWorker(nodeName, { clusterContext, kubectl }) {
  if (!nodeName) {
    throw new Error('Worker node name is required.');
  }
  const node = JSON.parse(kubectl(['get', 'node', nodeName, '-o', 'json']));
  const trackedUids = readTrackedWorkerUids(clusterContext);
  if (!isOwnedSuiteResource(node, trackedUids, true)) {
    throw new Error(
      `Refusing to mutate "${nodeName}" because it lacks label ${SUITE_SELECTOR} or lacks a matching recorded UID.`
    );
  }
  return node;
}

/**
 * Executes a `scale-harness.mjs` subcommand using either live `kubectl` or injected test doubles.
 *
 * @param {{
 *   cmd: string,
 *   args?: string[],
 *   clusterContext?: string,
 *   kubectl?: (args: string[], input?: string) => string,
 *   kubectlAsync?: (args: string[]) => Promise<{ stdout: string, stderr: string }>,
 *   createResourcesAndRecordUids?: (docs: string[], recordFn: Function) => Record<string, string>,
 * }} options Invocation options.
 */
export async function runScaleHarness({
  cmd,
  args = [],
  clusterContext = requireClusterContext(),
  kubectl: injectedKubectl,
  kubectlAsync: injectedKubectlAsync,
  createResourcesAndRecordUids: injectedCreateResources,
}) {
  const CLUSTER_CONTEXT = clusterContext;
  const argv = [process.argv[0], process.argv[1], cmd, ...args];

  function withContext(kubectlArgs) {
    return ['--context', CLUSTER_CONTEXT, ...kubectlArgs];
  }

  const kubectl =
    injectedKubectl ??
    function defaultKubectl(kubectlArgs, input = undefined) {
      const res = spawnSync('kubectl', withContext(kubectlArgs), {
        input,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      });
      if (res.status !== 0) {
        throw new Error(`kubectl ${kubectlArgs.join(' ')} failed: ${res.stderr || res.stdout}`);
      }
      return res.stdout;
    };

  const kubectlAsync =
    injectedKubectlAsync ??
    function defaultKubectlAsync(kubectlArgs) {
      return execFileAsync('kubectl', withContext(kubectlArgs));
    };

  function getOwnedWorkers() {
    const labeled = JSON.parse(kubectl(['get', 'nodes', '-l', SUITE_SELECTOR, '-o', 'json'])).items;
    const trackedUids = readTrackedWorkerUids(CLUSTER_CONTEXT);
    return labeled.filter(node => isOwnedSuiteResource(node, trackedUids, true));
  }

  const createResourcesAndRecordUids =
    injectedCreateResources ??
    function defaultCreateResourcesAndRecordUids(docs, recordFn) {
      if (docs.length === 0) return {};
      const res = spawnSync('kubectl', withContext(['create', '-f', '-', '-o', 'json']), {
        input: docs.join('\n---\n'),
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      });
      const createdUids = extractCreatedUids(res.stdout || '', { allowPartial: res.status !== 0 });
      if (Object.keys(createdUids).length > 0) {
        recordFn(CLUSTER_CONTEXT, createdUids);
      }
      if (res.status !== 0) {
        throw new Error(`kubectl create -f - -o json failed: ${res.stderr || res.stdout}`);
      }
      return createdUids;
    };

  function verifyTierState(tier, expectedState, checkNodeCondition) {
    const workers = getOwnedWorkers();
    const evals = JSON.parse(kubectl(['get', 'nodereadinessevaluations', '-o', 'json'])).items;
    const evalMap = new Map(evals.map(e => [e.metadata.name, e]));
    const expectedRules = Array.from({ length: 20 }, (_, i) => `ux-scale-${i + 1}`);
    const wantCondStatus = expectedState === 'Available' ? 'True' : 'False';

    const incomplete = workers.filter(node => {
      const name = node.metadata.name;
      if (checkNodeCondition) {
        const cond = (node.status?.conditions ?? []).find(
          c => c.type === 'network.k8s.io/CalicoReady'
        );
        if (!cond || cond.status !== wantCondStatus) return true;
      }

      return !isEvaluationComplete(evalMap.get(name), expectedState, expectedRules);
    });

    return {
      workers: workers.length,
      totalNREs: evals.length,
      complete: workers.length - incomplete.length,
      firstIncomplete: incomplete[0]?.metadata.name ?? null,
    };
  }

  function summarizeRuleStatusCounts() {
    const rules = JSON.parse(
      kubectl(['get', 'nodereadinessrules', '-l', 'suite=nrc-ux-scale', '-o', 'json'])
    ).items;
    const counts = rules.map(r => ({
      name: r.metadata.name,
      nodeEvaluations: r.status?.nodeEvaluations?.length ?? 0,
      failedNodes: r.status?.failedNodes?.length ?? 0,
    }));
    const evalCounts = counts.map(c => c.nodeEvaluations);
    const failedCounts = counts.map(c => c.failedNodes);
    return {
      ruleCount: counts.length,
      minNodeEvaluations: evalCounts.length ? Math.min(...evalCounts) : 0,
      maxNodeEvaluations: evalCounts.length ? Math.max(...evalCounts) : 0,
      totalNodeEvaluations: evalCounts.reduce((a, b) => a + b, 0),
      minFailedNodes: failedCounts.length ? Math.min(...failedCounts) : 0,
      maxFailedNodes: failedCounts.length ? Math.max(...failedCounts) : 0,
      perRuleSample: counts.slice(0, 3),
    };
  }

  function ensureSuiteWorkers(tier, templatePath) {
    if (!Number.isInteger(tier) || tier <= 0) {
      throw new Error(`Invalid worker tier: ${tier}`);
    }
    if (!templatePath) {
      throw new Error('Template path to kwok-template.yaml is required');
    }
    const labeledTemplate = injectSuiteLabelIntoNodeYaml(fs.readFileSync(templatePath, 'utf8'));
    const existingAll = JSON.parse(kubectl(['get', 'nodes', '-o', 'json'])).items;
    const existingByName = new Map(existingAll.map(n => [n.metadata.name, n]));
    const trackedUids = readTrackedWorkerUids(CLUSTER_CONTEXT);

    const nodesToCreate = [];
    const createdNames = [];
    const ownedNames = [];
    for (let i = 0; i < tier; i++) {
      const name = `kwok-node-${i}`;
      const existing = existingByName.get(name);
      if (existing) {
        if (!isOwnedSuiteResource(existing, trackedUids, true)) {
          throw new Error(
            `Refusing to adopt existing node "${name}" because it lacks label ${SUITE_SELECTOR} or its UID changed.`
          );
        }
        ownedNames.push(name);
      } else {
        nodesToCreate.push(
          labeledTemplate
            .replaceAll('name: kwok-node-0', `name: ${name}`)
            .replaceAll('kubernetes.io/hostname: kwok-node-0', `kubernetes.io/hostname: ${name}`)
        );
        createdNames.push(name);
        ownedNames.push(name);
      }
    }

    for (let i = 0; i < nodesToCreate.length; i += 100) {
      createResourcesAndRecordUids(nodesToCreate.slice(i, i + 100), recordTrackedWorkerUids);
    }
    return { created: createdNames.length, totalOwned: ownedNames.length, ownedNames };
  }

  if (cmd === 'apply-rules') {
    const existingRules = JSON.parse(kubectl(['get', 'nodereadinessrules', '-o', 'json'])).items;
    const existingByName = new Map(existingRules.map(r => [r.metadata.name, r]));
    const trackedRuleUids = readTrackedRuleUids(CLUSTER_CONTEXT);

    const rulesToCreate = [];
    const rulesToUpdate = [];
    const updatedRuleNames = [];

    for (let i = 1; i <= 20; i++) {
      const name = `ux-scale-${i}`;
      const yamlDoc = `apiVersion: readiness.node.x-k8s.io/v1alpha1
kind: NodeReadinessRule
metadata:
  name: ${name}
  labels:
    suite: nrc-ux-scale
spec:
  enforcementMode: continuous
  nodeSelector:
    matchLabels:
      type: kwok
      suite: nrc-ux-scale
  conditions:
    - type: network.k8s.io/CalicoReady
      requiredStatus: "True"
      defaultStatus: "False"
  taint:
    key: readiness.k8s.io/scale-rule-${i}
    effect: NoSchedule`;

      const existing = existingByName.get(name);
      if (existing) {
        if (!isOwnedSuiteResource(existing, trackedRuleUids, true)) {
          throw new Error(
            `Refusing to adopt or modify existing rule "${name}" because it lacks label ${SUITE_SELECTOR} or lacks a matching recorded UID.`
          );
        }
        rulesToUpdate.push(yamlDoc);
        updatedRuleNames.push(name);
      } else {
        rulesToCreate.push(yamlDoc);
      }
    }

    const recordedUids = {};
    if (rulesToUpdate.length > 0) {
      kubectl(['apply', '-f', '-'], rulesToUpdate.join('\n---\n'));
      for (const name of updatedRuleNames) {
        if (trackedRuleUids[name]) {
          recordedUids[name] = trackedRuleUids[name];
        }
      }
    }
    const createdUids = createResourcesAndRecordUids(rulesToCreate, recordTrackedRuleUids);
    Object.assign(recordedUids, createdUids);
    if (Object.keys(recordedUids).length > 0) {
      recordTrackedRuleUids(CLUSTER_CONTEXT, recordedUids);
    }
    console.log(
      JSON.stringify({
        created: rulesToCreate.length,
        updated: rulesToUpdate.length,
        tracked: Object.keys(recordedUids).length,
      })
    );
  } else if (cmd === 'set-condition') {
    const status = argv[3]; // "True" or "False"
    const reason = status === 'True' ? 'CalicoReady' : 'CalicoNotReady';
    const message = status === 'True' ? 'Calico CNI is ready' : 'Calico CNI is not ready';
    const items = getOwnedWorkers();
    if (items.length === 0) {
      throw new Error(
        `No benchmark-owned workers found in context "${CLUSTER_CONTEXT}" (label ${SUITE_SELECTOR}).`
      );
    }
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const patchStr = JSON.stringify({
      status: {
        conditions: [
          {
            type: 'network.k8s.io/CalicoReady',
            status,
            lastHeartbeatTime: now,
            lastTransitionTime: now,
            reason,
            message,
          },
        ],
      },
    });
    const t0 = performance.now();
    let idx = 0;
    let errors = 0;
    const concurrency = 8;

    async function asyncWorker() {
      while (idx < items.length) {
        const nodeName = items[idx++].metadata.name;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await kubectlAsync([
              'patch',
              'node',
              nodeName,
              '--subresource=status',
              '--type=strategic',
              '-p',
              patchStr,
            ]);
            break;
          } catch (err) {
            if (attempt === 2) {
              errors++;
              console.error(`Failed patching ${nodeName}: ${err.message}`);
            } else {
              await new Promise(r => setTimeout(r, 200 * (attempt + 1)));
            }
          }
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => asyncWorker()));
    const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
    console.log(
      JSON.stringify({
        nodes: items.length,
        status,
        errors,
        elapsedSec: Number(elapsedSec),
        rateNodesPerSec: Number((items.length / Number(elapsedSec)).toFixed(2)),
      })
    );
    if (errors > 0) {
      process.exitCode = 1;
    }
  } else if (cmd === 'flip-one') {
    const nodeName = argv[3];
    const status = argv[4];
    requireOwnedWorker(nodeName, { clusterContext: CLUSTER_CONTEXT, kubectl });
    const reason = status === 'True' ? 'CalicoReady' : 'CalicoNotReady';
    const message = status === 'True' ? 'Calico CNI is ready' : 'Calico CNI is not ready';
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const patchStr = JSON.stringify({
      status: {
        conditions: [
          {
            type: 'network.k8s.io/CalicoReady',
            status,
            lastHeartbeatTime: now,
            lastTransitionTime: now,
            reason,
            message,
          },
        ],
      },
    });
    kubectl([
      'patch',
      'node',
      nodeName,
      '--subresource=status',
      '--type=strategic',
      '-p',
      patchStr,
    ]);
    console.log(`Patched ${nodeName} CalicoReady=${status}`);
  } else if (cmd === 'ensure-workers') {
    const tier = Number(argv[3]);
    const templatePath = argv[4];
    const result = ensureSuiteWorkers(tier, templatePath);
    console.log(JSON.stringify({ context: CLUSTER_CONTEXT, ...result }));
  } else if (cmd === 'seed-nres') {
    const tier = Number(argv[3]);
    const templatePath = argv[4];
    ensureSuiteWorkers(tier, templatePath);

    const rulesRaw = JSON.parse(
      kubectl(['get', 'nodereadinessrules', '-l', 'suite=nrc-ux-scale', '-o', 'json'])
    ).items;
    const uidByName = new Map(rulesRaw.map(r => [r.metadata.name, r.metadata.uid]));
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const ruleEntries = Array.from({ length: 20 }, (_, idx) => {
      const ruleName = `ux-scale-${idx + 1}`;
      return {
        ruleName,
        ruleUID:
          uidByName.get(ruleName) || `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
        enforcementMode: 'continuous',
        conditionPolicy: 'allOf',
        ruleStatus: 'Unsatisfied',
        taintStatus: 'Present',
        taintKey: `readiness.k8s.io/scale-rule-${idx + 1}`,
        taintEffect: 'NoSchedule',
        reason: 'ConditionsNotMet',
        message: 'Required condition network.k8s.io/CalicoReady is False',
        firstEvaluatedAt: now,
        lastEvaluatedAt: now,
        taintObservedAt: now,
        taintAddedAt: now,
        readinessConditions: [
          {
            type: 'network.k8s.io/CalicoReady',
            requiredStatus: 'True',
            currentStatus: 'Unknown',
            defaultStatus: 'False',
          },
        ],
      };
    });

    const expectedRuleNames = ruleEntries.map(r => r.ruleName);
    const existingNres = JSON.parse(
      kubectl(['get', 'nodereadinessevaluations', '-o', 'json'])
    ).items;
    const nreMap = new Map(existingNres.map(e => [e.metadata.name, e]));

    const specsToApply = [];
    const statusesToSeed = [];
    for (let i = 0; i < tier; i++) {
      const name = `kwok-node-${i}`;
      const existing = nreMap.get(name);
      if (existing && existing.spec?.nodeName !== name) {
        throw new Error(
          `Refusing to seed evaluation "${name}" because it does not target the benchmark worker.`
        );
      }
      if (!existing) {
        specsToApply.push(`apiVersion: readiness.node.x-k8s.io/v1alpha1
kind: NodeReadinessEvaluation
metadata:
  name: ${name}
  labels:
    suite: nrc-ux-scale
spec:
  nodeName: ${name}`);
      }
      if (!isEvaluationComplete(existing, 'NotAvailable', expectedRuleNames)) {
        statusesToSeed.push({
          metadata: { name },
          status: {
            state: 'NotAvailable',
            conditions: [
              {
                type: 'Evaluated',
                status: 'True',
                reason: 'AllRulesEvaluated',
                message: 'All applicable readiness rules evaluated',
                lastTransitionTime: now,
              },
              {
                type: 'Available',
                status: 'False',
                reason: 'RulesUnsatisfied',
                message: '20 rules unsatisfied',
                lastTransitionTime: now,
              },
            ],
            rules: ruleEntries,
          },
        });
      }
    }

    for (let i = 0; i < specsToApply.length; i += 100) {
      createResourcesAndRecordUids(specsToApply.slice(i, i + 100), recordTrackedEvalUids);
    }

    let sIdx = 0;
    let seeded = 0;
    async function statusWorker() {
      while (sIdx < statusesToSeed.length) {
        const obj = statusesToSeed[sIdx++];
        const patchBody = JSON.stringify({ status: obj.status });
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await kubectlAsync([
              'patch',
              'nodereadinessevaluation',
              obj.metadata.name,
              '--subresource=status',
              '--type=merge',
              '-p',
              patchBody,
            ]);
            seeded++;
            break;
          } catch (err) {
            if (attempt === 2) throw err;
            await new Promise(r => setTimeout(r, 300));
          }
        }
      }
    }
    await Promise.all(Array.from({ length: 8 }, () => statusWorker()));
    console.log(`Seeded ${seeded} NRE statuses for tier ${tier}`);
  } else if (cmd === 'seed-nre-state') {
    const nodeName = argv[3];
    const state = argv[4]; // 'Available' or 'NotAvailable'
    requireOwnedWorker(nodeName, { clusterContext: CLUSTER_CONTEXT, kubectl });
    const ev = JSON.parse(kubectl(['get', 'nodereadinessevaluation', nodeName, '-o', 'json']));
    if (ev.spec?.nodeName && ev.spec.nodeName !== nodeName) {
      requireOwnedWorker(ev.spec.nodeName, { clusterContext: CLUSTER_CONTEXT, kubectl });
    }
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const isAvail = state === 'Available';
    const rules = (ev.status?.rules ?? []).map(r => ({
      ...r,
      ruleStatus: isAvail ? 'Satisfied' : 'Unsatisfied',
      taintStatus: isAvail ? 'Absent' : 'Present',
      reason: isAvail ? 'AllConditionsSatisfied' : 'ConditionsNotMet',
      lastEvaluatedAt: now,
      readinessConditions: (r.readinessConditions ?? []).map(c => ({
        ...c,
        currentStatus: isAvail ? 'True' : 'False',
      })),
    }));
    const status = {
      state,
      conditions: [
        {
          type: 'Evaluated',
          status: 'True',
          reason: 'AllRulesEvaluated',
          message: 'All applicable readiness rules evaluated',
          lastTransitionTime: now,
        },
        {
          type: 'Available',
          status: isAvail ? 'True' : 'False',
          reason: isAvail ? 'AllRulesSatisfied' : 'RulesUnsatisfied',
          message: isAvail ? 'All rules satisfied' : 'Rules unsatisfied',
          lastTransitionTime: now,
        },
      ],
      rules,
    };
    kubectl([
      'patch',
      'nodereadinessevaluation',
      nodeName,
      '--subresource=status',
      '--type=merge',
      '-p',
      JSON.stringify({ status }),
    ]);
    console.log(`Patched NRE ${nodeName} -> ${state}`);
  } else if (cmd === 'check-tier') {
    const tier = Number(argv[3]);
    const expectedState = argv[4] || 'NotAvailable';
    const checkNodeCondition = argv.includes('--live');
    const summary = verifyTierState(tier, expectedState, checkNodeCondition);
    console.log(JSON.stringify(summary));
    if (summary.workers !== tier || summary.complete !== tier) {
      process.exitCode = 1;
    }
  } else if (cmd === 'check-rules') {
    console.log(JSON.stringify(summarizeRuleStatusCounts(), null, 2));
  } else if (cmd === 'cleanup') {
    const trackedRuleUids = readTrackedRuleUids(CLUSTER_CONTEXT);
    const labeledRules = JSON.parse(
      kubectl(['get', 'nodereadinessrules', '-l', SUITE_SELECTOR, '-o', 'json'])
    ).items;
    const ownedRules = labeledRules.filter(r => isOwnedSuiteResource(r, trackedRuleUids, true));
    const preservedRuleCount = labeledRules.length - ownedRules.length;
    if (preservedRuleCount > 0) {
      console.error(
        `Preserving ${preservedRuleCount} ${SUITE_SELECTOR} rule(s) without a matching recorded UID in ${CLUSTER_CONTEXT}.`
      );
    }
    for (const r of ownedRules) {
      const resourceName = `nodereadinessrule/${r.metadata.name}`;
      kubectl(['patch', resourceName, '--type=merge', '-p', '{"metadata":{"finalizers":null}}']);
      kubectl(['delete', resourceName, '--ignore-not-found', '--wait=false']);
    }
    clearTrackedRules(CLUSTER_CONTEXT);

    // Restrict cleanup strictly to current benchmark-owned workers (verified via recorded UID)
    // and evaluations linked to those verified workers or matching a recorded evaluation UID.
    const labeledWorkers = JSON.parse(
      kubectl(['get', 'nodes', '-l', SUITE_SELECTOR, '-o', 'json'])
    ).items;
    const trackedWorkerUids = readTrackedWorkerUids(CLUSTER_CONTEXT);
    const ownedWorkerNodes = labeledWorkers.filter(n =>
      isOwnedSuiteResource(n, trackedWorkerUids, true)
    );
    const preservedLabeledWorkers = labeledWorkers.length - ownedWorkerNodes.length;
    if (preservedLabeledWorkers > 0) {
      console.error(
        `Preserving ${preservedLabeledWorkers} ${SUITE_SELECTOR} worker(s) without a matching recorded UID in ${CLUSTER_CONTEXT}.`
      );
    }
    const ownedWorkerNameSet = new Set(ownedWorkerNodes.map(n => n.metadata.name));

    const trackedEvalUids = readTrackedEvalUids(CLUSTER_CONTEXT);
    const allEvals = JSON.parse(kubectl(['get', 'nodereadinessevaluations', '-o', 'json'])).items;
    const ownedNres = allEvals.filter(e =>
      isOwnedEvaluation(e, ownedWorkerNameSet, trackedEvalUids)
    );
    const preservedLabeledNres = allEvals.filter(
      e =>
        e.metadata?.labels?.[SUITE_LABEL_KEY] === SUITE_LABEL_VALUE &&
        !isOwnedEvaluation(e, ownedWorkerNameSet, trackedEvalUids)
    ).length;
    if (preservedLabeledNres > 0) {
      console.error(
        `Preserving ${preservedLabeledNres} ${SUITE_SELECTOR} evaluation(s) without a verified worker or recorded UID in ${CLUSTER_CONTEXT}.`
      );
    }
    const benchmarkNres = ownedNres.map(e => `nodereadinessevaluation/${e.metadata.name}`);

    for (let i = 0; i < benchmarkNres.length; i += 100) {
      kubectl(['delete', ...benchmarkNres.slice(i, i + 100), '--ignore-not-found', '--wait=false']);
    }

    const benchmarkNodes = ownedWorkerNodes.map(n => `node/${n.metadata.name}`);
    for (let i = 0; i < benchmarkNodes.length; i += 100) {
      kubectl([
        'delete',
        ...benchmarkNodes.slice(i, i + 100),
        '--ignore-not-found',
        '--wait=false',
      ]);
    }

    clearTrackedEvals(CLUSTER_CONTEXT);
    clearTrackedWorkers(CLUSTER_CONTEXT);
    const allKwokNodes = JSON.parse(
      kubectl(['get', 'nodes', '-l', 'type=kwok', '-o', 'json'])
    ).items;
    const preservedKwokNodes = allKwokNodes.filter(
      n => !ownedWorkerNameSet.has(n.metadata.name)
    ).length;
    console.log(
      JSON.stringify({
        context: CLUSTER_CONTEXT,
        deletedRules: ownedRules.length,
        preservedRules: preservedRuleCount,
        deletedNREs: benchmarkNres.length,
        deletedKwokNodes: benchmarkNodes.length,
        preservedKwokNodes,
        preservedNREs: allEvals.length - benchmarkNres.length,
      })
    );
  }
}

const isDirectExecution = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
})();

if (isDirectExecution) {
  await runScaleHarness({
    cmd: process.argv[2],
    args: process.argv.slice(3),
    clusterContext: requireClusterContext(),
  });
}
