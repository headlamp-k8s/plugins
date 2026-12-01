import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import {
  clearTrackedWorkers,
  injectSuiteLabelIntoNodeYaml,
  readTrackedWorkerUids,
  recordTrackedWorkerUids,
  requireClusterContext,
  SUITE_LABEL_KEY,
  SUITE_LABEL_VALUE,
  SUITE_SELECTOR,
} from './scale-common.mjs';

const execFileAsync = promisify(execFile);
const cmd = process.argv[2];
const CLUSTER_CONTEXT = requireClusterContext();

function withContext(args) {
  return ['--context', CLUSTER_CONTEXT, ...args];
}

function kubectl(args, input = undefined) {
  const res = spawnSync('kubectl', withContext(args), {
    input,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`kubectl ${args.join(' ')} failed: ${res.stderr || res.stdout}`);
  }
  return res.stdout;
}

function kubectlAsync(args) {
  return execFileAsync('kubectl', withContext(args));
}

function isOwnedSuiteNode(node, trackedUids) {
  if (node?.metadata?.labels?.[SUITE_LABEL_KEY] !== SUITE_LABEL_VALUE) {
    return false;
  }
  const recordedUid = trackedUids[node.metadata.name];
  if (recordedUid && node.metadata?.uid && node.metadata.uid !== recordedUid) {
    return false;
  }
  return true;
}

function getOwnedWorkers() {
  const labeled = JSON.parse(kubectl(['get', 'nodes', '-l', SUITE_SELECTOR, '-o', 'json'])).items;
  const trackedUids = readTrackedWorkerUids(CLUSTER_CONTEXT);
  return labeled.filter(node => isOwnedSuiteNode(node, trackedUids));
}

function verifyTierState(tier, expectedState, checkNodeCondition) {
  const workers = getOwnedWorkers();
  const evals = JSON.parse(kubectl(['get', 'nodereadinessevaluations', '-o', 'json'])).items;
  const evalMap = new Map(evals.map(e => [e.metadata.name, e]));
  const expectedRules = Array.from({ length: 20 }, (_, i) => `ux-scale-${i + 1}`);
  const expectedRuleSet = new Set(expectedRules);
  const wantRuleStatus = expectedState === 'Available' ? 'Satisfied' : 'Unsatisfied';
  const wantTaintStatus = expectedState === 'Available' ? 'Absent' : 'Present';
  const wantCondStatus = expectedState === 'Available' ? 'True' : 'False';

  const incomplete = workers.filter(node => {
    const name = node.metadata.name;
    if (checkNodeCondition) {
      const cond = (node.status?.conditions ?? []).find(
        c => c.type === 'network.k8s.io/CalicoReady'
      );
      if (!cond || cond.status !== wantCondStatus) return true;
    }

    const ev = evalMap.get(name);
    if (!ev || ev.status?.state !== expectedState) return true;
    const rules = ev.status?.rules ?? [];
    // Enforce exact cardinality and exact expected unique rule names
    if (rules.length !== expectedRules.length) return true;

    const matched = new Set();
    for (const r of rules) {
      if (
        !expectedRuleSet.has(r.ruleName) ||
        r.ruleStatus !== wantRuleStatus ||
        r.taintStatus !== wantTaintStatus
      ) {
        return true;
      }
      matched.add(r.ruleName);
    }
    return matched.size !== expectedRules.length;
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
      if (!isOwnedSuiteNode(existing, trackedUids)) {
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
    kubectl(['apply', '-f', '-'], nodesToCreate.slice(i, i + 100).join('\n---\n'));
  }

  const ownedNameSet = new Set(ownedNames);
  const currentSuiteNodes = JSON.parse(
    kubectl(['get', 'nodes', '-l', SUITE_SELECTOR, '-o', 'json'])
  ).items;
  const uidMap = {};
  for (const node of currentSuiteNodes) {
    if (
      ownedNameSet.has(node.metadata.name) &&
      node.metadata?.labels?.[SUITE_LABEL_KEY] === SUITE_LABEL_VALUE &&
      node.metadata?.uid
    ) {
      uidMap[node.metadata.name] = node.metadata.uid;
    }
  }
  recordTrackedWorkerUids(CLUSTER_CONTEXT, uidMap);
  return { created: createdNames.length, totalOwned: ownedNames.length, ownedNames };
}

if (cmd === 'apply-rules') {
  const docs = [];
  for (let i = 1; i <= 20; i++) {
    docs.push(`apiVersion: readiness.node.x-k8s.io/v1alpha1
kind: NodeReadinessRule
metadata:
  name: ux-scale-${i}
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
    effect: NoSchedule`);
  }
  kubectl(['apply', '-f', '-'], docs.join('\n---\n'));
  console.log('Applied 20 ux-scale rules');
} else if (cmd === 'set-condition') {
  const status = process.argv[3]; // "True" or "False"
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
} else if (cmd === 'flip-one') {
  const nodeName = process.argv[3];
  const status = process.argv[4];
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
  kubectl(['patch', 'node', nodeName, '--subresource=status', '--type=strategic', '-p', patchStr]);
  console.log(`Patched ${nodeName} CalicoReady=${status}`);
} else if (cmd === 'ensure-workers') {
  const tier = Number(process.argv[3]);
  const templatePath = process.argv[4];
  const result = ensureSuiteWorkers(tier, templatePath);
  console.log(JSON.stringify({ context: CLUSTER_CONTEXT, ...result }));
} else if (cmd === 'seed-nres') {
  const tier = Number(process.argv[3]);
  const templatePath = process.argv[4];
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

  const existingNres = JSON.parse(kubectl(['get', 'nodereadinessevaluations', '-o', 'json'])).items;
  const nreMap = new Map(existingNres.map(e => [e.metadata.name, e]));

  const specsToApply = [];
  const statusesToSeed = [];
  for (let i = 0; i < tier; i++) {
    const name = `kwok-node-${i}`;
    const existing = nreMap.get(name);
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
    if (
      !existing ||
      existing.status?.state !== 'NotAvailable' ||
      (existing.status?.rules?.length ?? 0) !== 20
    ) {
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
    kubectl(['apply', '-f', '-'], specsToApply.slice(i, i + 100).join('\n---\n'));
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
  const nodeName = process.argv[3];
  const state = process.argv[4]; // 'Available' or 'NotAvailable'
  const ev = JSON.parse(kubectl(['get', 'nodereadinessevaluation', nodeName, '-o', 'json']));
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
  const tier = Number(process.argv[3]);
  const expectedState = process.argv[4] || 'NotAvailable';
  const checkNodeCondition = process.argv.includes('--live');
  const summary = verifyTierState(tier, expectedState, checkNodeCondition);
  console.log(JSON.stringify(summary));
  if (summary.workers !== tier || summary.complete !== tier) {
    process.exitCode = 1;
  }
} else if (cmd === 'check-rules') {
  console.log(JSON.stringify(summarizeRuleStatusCounts(), null, 2));
} else if (cmd === 'cleanup') {
  const scaleRules = kubectl([
    'get',
    'nodereadinessrules',
    '-l',
    'suite=nrc-ux-scale',
    '-o',
    'name',
  ])
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  for (const r of scaleRules) {
    kubectl(['patch', r, '--type=merge', '-p', '{"metadata":{"finalizers":null}}']);
  }
  kubectl([
    'delete',
    'nodereadinessrules',
    '-l',
    'suite=nrc-ux-scale',
    '--ignore-not-found',
    '--wait=false',
  ]);

  // Restrict cleanup strictly to current benchmark-labeled workers (with UID check) and their evaluations
  const ownedWorkerNodes = getOwnedWorkers();
  const ownedWorkerNameSet = new Set(ownedWorkerNodes.map(n => n.metadata.name));

  const allEvals = JSON.parse(kubectl(['get', 'nodereadinessevaluations', '-o', 'json'])).items;
  const benchmarkNres = allEvals
    .filter(
      e =>
        e.metadata?.labels?.[SUITE_LABEL_KEY] === SUITE_LABEL_VALUE ||
        ownedWorkerNameSet.has(e.metadata?.name || '')
    )
    .map(e => `nodereadinessevaluation/${e.metadata.name}`);

  for (let i = 0; i < benchmarkNres.length; i += 100) {
    kubectl(['delete', ...benchmarkNres.slice(i, i + 100), '--ignore-not-found', '--wait=false']);
  }

  const benchmarkNodes = ownedWorkerNodes.map(n => `node/${n.metadata.name}`);
  for (let i = 0; i < benchmarkNodes.length; i += 100) {
    kubectl(['delete', ...benchmarkNodes.slice(i, i + 100), '--ignore-not-found', '--wait=false']);
  }

  clearTrackedWorkers(CLUSTER_CONTEXT);
  const allKwokNodes = JSON.parse(kubectl(['get', 'nodes', '-l', 'type=kwok', '-o', 'json'])).items;
  const preservedKwokNodes = allKwokNodes.filter(
    n => !ownedWorkerNameSet.has(n.metadata.name)
  ).length;
  console.log(
    JSON.stringify({
      context: CLUSTER_CONTEXT,
      deletedRules: scaleRules.length,
      deletedNREs: benchmarkNres.length,
      deletedKwokNodes: benchmarkNodes.length,
      preservedKwokNodes,
      preservedNREs: allEvals.length - benchmarkNres.length,
    })
  );
}
