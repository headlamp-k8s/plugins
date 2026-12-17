// Run from the plugin directory with Node 24: node test-files/scale/evaluation-list.cjs
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { getEvaluationSummary } = require('../../src/utils/evaluationStats.ts');

function makeRule(index, blocked) {
  return {
    ruleName: `scale-rule-${index}`,
    ruleUID: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    ruleStatus: blocked ? 'Unsatisfied' : 'Satisfied',
    taintStatus: blocked ? 'Present' : 'Absent',
    taintKey: `scale.example.org/rule-${index}`,
    taintEffect: 'NoSchedule',
    conditionPolicy: 'allOf',
    reason: blocked ? 'ConditionsNotMet' : 'AllConditionsSatisfied',
    lastEvaluatedAt: '2026-11-01T00:00:00Z',
    readinessConditions: [
      {
        type: `scale.example.org/Ready${index}`,
        currentStatus: blocked ? 'False' : 'True',
        requiredStatus: 'True',
      },
    ],
  };
}

function makeList(nodeCount, ruleCount) {
  const readyRules = Array.from({ length: ruleCount }, (_, i) => makeRule(i, false));
  const blockedRules = [makeRule(0, true), ...readyRules.slice(1)];
  const items = Array.from({ length: nodeCount }, (_, i) => {
    const name = `kwok-node-${i}`;
    const blocked = i % 10 === 0;
    return {
      apiVersion: 'readiness.node.x-k8s.io/v1alpha1',
      kind: 'NodeReadinessEvaluation',
      metadata: { name },
      spec: { nodeName: name },
      status: {
        state: blocked ? 'NotAvailable' : 'Available',
        rules: blocked ? blockedRules : readyRules,
      },
    };
  });
  return JSON.stringify({
    apiVersion: 'readiness.node.x-k8s.io/v1alpha1',
    kind: 'NodeReadinessEvaluationList',
    items,
  });
}

function measure(json, nodes, rules) {
  const start = performance.now();
  const { items } = JSON.parse(json);
  const parsed = performance.now();
  let blocked = 0;
  let satisfied = 0;
  for (const item of items) {
    const summary = getEvaluationSummary(item);
    if (summary.unsatisfied > 0) blocked++;
    satisfied += summary.satisfied;
  }
  const finished = performance.now();
  assert.equal(items.length, nodes);
  assert.equal(blocked, nodes / 10);
  assert.equal(satisfied, nodes * rules - blocked);
  return { parse: parsed - start, summarize: finished - parsed };
}

function median(values) {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

console.log('nodes,rules_per_node,utf8_bytes,median_parse_ms,median_summarize_ms');
for (const nodes of [100, 500, 1000, 1500]) {
  for (const rules of [1, 20]) {
    const json = makeList(nodes, rules);
    measure(json, nodes, rules);
    const runs = Array.from({ length: 7 }, () => measure(json, nodes, rules));
    console.log(
      [
        nodes,
        rules,
        Buffer.byteLength(json),
        median(runs.map(run => run.parse)).toFixed(2),
        median(runs.map(run => run.summarize)).toFixed(2),
      ].join(',')
    );
  }
}
