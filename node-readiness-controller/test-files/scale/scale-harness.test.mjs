import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  clearTrackedWorkers,
  recordTrackedWorkerUids,
  SUITE_LABEL_KEY,
  SUITE_LABEL_VALUE,
  trackedWorkersPath,
} from './scale-common.mjs';
import { runScaleHarness } from './scale-harness.mjs';

function makeContext(suffix) {
  return `vitest-scale-${process.pid}-${suffix}`;
}

function createMockKubectl({ nodesByName = {}, evalsByName = {} }) {
  const calls = [];
  const kubectl = args => {
    calls.push(args);
    const [verb, resource, name] = args;
    if (verb === 'get' && resource === 'node') {
      const node = nodesByName[name];
      if (!node) {
        throw new Error(`nodes "${name}" not found`);
      }
      return JSON.stringify(node);
    }
    if (verb === 'get' && resource === 'nodereadinessevaluation') {
      const ev = evalsByName[name];
      if (!ev) {
        throw new Error(`nodereadinessevaluations.readiness.node.x-k8s.io "${name}" not found`);
      }
      return JSON.stringify(ev);
    }
    if (verb === 'patch') {
      return '{}';
    }
    throw new Error(`Unexpected kubectl call: ${args.join(' ')}`);
  };

  return {
    calls,
    kubectl,
    patchCalls: () => calls.filter(args => args[0] === 'patch'),
  };
}

describe('scale-harness single-node ownership guards', () => {
  const createdContexts = [];

  function trackContext(ctx) {
    createdContexts.push(ctx);
    return ctx;
  }

  afterEach(() => {
    while (createdContexts.length > 0) {
      const ctx = createdContexts.pop();
      clearTrackedWorkers(ctx);
      const filePath = trackedWorkersPath(ctx);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  });

  it('rejects flip-one on an untracked node without issuing any patch calls', async () => {
    const ctx = trackContext(makeContext('flip-untracked'));
    const mock = createMockKubectl({
      nodesByName: {
        'prod-node-1': {
          metadata: {
            name: 'prod-node-1',
            uid: 'uid-prod-1',
            labels: { [SUITE_LABEL_KEY]: SUITE_LABEL_VALUE },
          },
        },
      },
    });

    await expect(
      runScaleHarness({
        cmd: 'flip-one',
        args: ['prod-node-1', 'True'],
        clusterContext: ctx,
        kubectl: mock.kubectl,
      })
    ).rejects.toThrow(/Refusing to mutate "prod-node-1"/);
    expect(mock.patchCalls()).toHaveLength(0);
  });

  it('rejects flip-one when node lacks suite label or UID mismatches, with zero patch calls', async () => {
    const ctx = trackContext(makeContext('flip-unlabeled-or-mismatch'));
    recordTrackedWorkerUids(ctx, {
      'unlabeled-node': 'uid-unlabeled',
      'recreated-node': 'uid-old',
    });

    const mock = createMockKubectl({
      nodesByName: {
        'unlabeled-node': {
          metadata: { name: 'unlabeled-node', uid: 'uid-unlabeled', labels: {} },
        },
        'recreated-node': {
          metadata: {
            name: 'recreated-node',
            uid: 'uid-new',
            labels: { [SUITE_LABEL_KEY]: SUITE_LABEL_VALUE },
          },
        },
      },
    });

    await expect(
      runScaleHarness({
        cmd: 'flip-one',
        args: ['unlabeled-node', 'True'],
        clusterContext: ctx,
        kubectl: mock.kubectl,
      })
    ).rejects.toThrow(/Refusing to mutate "unlabeled-node"/);

    await expect(
      runScaleHarness({
        cmd: 'flip-one',
        args: ['recreated-node', 'True'],
        clusterContext: ctx,
        kubectl: mock.kubectl,
      })
    ).rejects.toThrow(/Refusing to mutate "recreated-node"/);

    expect(mock.patchCalls()).toHaveLength(0);
  });

  it('rejects seed-nre-state on an untracked or unowned node without issuing any patch calls', async () => {
    const ctx = trackContext(makeContext('seed-nre-untracked'));
    recordTrackedWorkerUids(ctx, {
      'unlabeled-node': 'uid-unlabeled',
      'kwok-node-0': 'uid-kwok-0',
    });

    const mock = createMockKubectl({
      nodesByName: {
        'untracked-node': {
          metadata: {
            name: 'untracked-node',
            uid: 'uid-untracked',
            labels: { [SUITE_LABEL_KEY]: SUITE_LABEL_VALUE },
          },
        },
        'unlabeled-node': {
          metadata: { name: 'unlabeled-node', uid: 'uid-unlabeled', labels: {} },
        },
        'kwok-node-0': {
          metadata: {
            name: 'kwok-node-0',
            uid: 'uid-kwok-0',
            labels: { [SUITE_LABEL_KEY]: SUITE_LABEL_VALUE },
          },
        },
      },
      evalsByName: {
        'untracked-node': {
          metadata: { name: 'untracked-node' },
          spec: { nodeName: 'untracked-node' },
          status: { rules: [] },
        },
        'unlabeled-node': {
          metadata: { name: 'unlabeled-node' },
          spec: { nodeName: 'unlabeled-node' },
          status: { rules: [] },
        },
        'kwok-node-0': {
          metadata: { name: 'kwok-node-0' },
          spec: { nodeName: 'untracked-node' },
          status: { rules: [] },
        },
      },
    });

    await expect(
      runScaleHarness({
        cmd: 'seed-nre-state',
        args: ['untracked-node', 'Available'],
        clusterContext: ctx,
        kubectl: mock.kubectl,
      })
    ).rejects.toThrow(/Refusing to mutate "untracked-node"/);

    await expect(
      runScaleHarness({
        cmd: 'seed-nre-state',
        args: ['unlabeled-node', 'Available'],
        clusterContext: ctx,
        kubectl: mock.kubectl,
      })
    ).rejects.toThrow(/Refusing to mutate "unlabeled-node"/);

    await expect(
      runScaleHarness({
        cmd: 'seed-nre-state',
        args: ['kwok-node-0', 'Available'],
        clusterContext: ctx,
        kubectl: mock.kubectl,
      })
    ).rejects.toThrow(/Refusing to mutate "untracked-node"/);

    expect(mock.patchCalls()).toHaveLength(0);
  });

  it('allows flip-one and seed-nre-state when worker carries suite label and matching recorded UID', async () => {
    const ctx = trackContext(makeContext('owned-ok'));
    recordTrackedWorkerUids(ctx, { 'kwok-node-0': 'uid-kwok-0' });

    const mock = createMockKubectl({
      nodesByName: {
        'kwok-node-0': {
          metadata: {
            name: 'kwok-node-0',
            uid: 'uid-kwok-0',
            labels: { [SUITE_LABEL_KEY]: SUITE_LABEL_VALUE },
          },
        },
      },
      evalsByName: {
        'kwok-node-0': {
          metadata: { name: 'kwok-node-0' },
          spec: { nodeName: 'kwok-node-0' },
          status: {
            rules: [
              {
                ruleName: 'ux-scale-1',
                readinessConditions: [
                  { type: 'network.k8s.io/CalicoReady', currentStatus: 'False' },
                ],
              },
            ],
          },
        },
      },
    });

    await runScaleHarness({
      cmd: 'flip-one',
      args: ['kwok-node-0', 'True'],
      clusterContext: ctx,
      kubectl: mock.kubectl,
    });
    await runScaleHarness({
      cmd: 'seed-nre-state',
      args: ['kwok-node-0', 'Available'],
      clusterContext: ctx,
      kubectl: mock.kubectl,
    });

    const patches = mock.patchCalls();
    expect(patches).toHaveLength(2);
    expect(patches[0].slice(0, 3)).toEqual(['patch', 'node', 'kwok-node-0']);
    expect(patches[1].slice(0, 3)).toEqual(['patch', 'nodereadinessevaluation', 'kwok-node-0']);
  });
});
