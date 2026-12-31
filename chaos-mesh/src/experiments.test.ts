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

import { expect, it } from 'vitest';
import { describeExperiment, type Experiment } from './experiments';

const experiment: Experiment = {
  kind: 'PodChaos',
  metadata: { name: 'kill-cart', namespace: 'shop' },
  spec: {
    action: 'pod-kill',
    duration: '10s',
    mode: 'one',
    selector: { labelSelectors: { app: 'cart' } },
  },
};

it('distinguishes the declared selector from status and per-container evidence', () => {
  const status = {
    conditions: [{ type: 'AllInjected', status: 'True' }],
    experiment: {
      desiredPhase: 'Run',
      containerRecords: [
        { id: 'shop/cart-0/web', phase: 'Injected', injectedCount: 1, recoveredCount: 0 },
      ],
    },
  };
  expect(describeExperiment({ ...experiment, status })).toMatchObject({
    phase: 'Injected',
    action: 'pod-kill',
    duration: '10s',
    targets: [{ mode: 'one', summary: 'shop: app=cart' }],
    records: [{ namespace: 'shop', pod: 'cart-0', injectedCount: 1, recoveredCount: 0 }],
  });
});

it.each([
  ['Paused', 'True', 'Paused'],
  ['AllRecovered', 'True', 'Recovered'],
  ['Selected', 'True', 'Selected'],
  ['AllInjected', 'False', 'Unknown'],
])('derives phase from %s=%s instead of reporting the desired state', (type, status, phase) => {
  const observation = { conditions: [{ type, status }], experiment: { desiredPhase: 'Run' } };
  expect(describeExperiment({ ...experiment, status: observation }).phase).toBe(phase);
});

it('preserves failed injection details without treating earlier failures as current', () => {
  const failure = {
    operation: 'Apply',
    type: 'Failed',
    message: 'container unavailable',
    timestamp: '2026-05-20T12:00:00Z',
  };
  const record = { id: 'shop/cart-0', phase: 'Not Injected', events: [failure] };
  const status = {
    conditions: [{ type: 'AllRecovered', status: 'True' }],
    experiment: { containerRecords: [record] },
  };
  expect(describeExperiment({ ...experiment, status })).toMatchObject({
    phase: 'Failed',
    records: [{ events: [failure] }],
  });
  record.events.push({ ...failure, type: 'Succeeded', message: '' });
  record.phase = 'Injected';
  status.conditions = [{ type: 'AllInjected', status: 'True' }];
  expect(describeExperiment({ ...experiment, status }).phase).toBe('Injected');
});

it('does not create pod links for unknown IDs or assume an unobserved state is successful', () => {
  const records = [{ id: 'unrecognized', phase: 'Not Injected' }];
  const status = { experiment: { containerRecords: records } };
  expect(describeExperiment({ ...experiment, status }).records[0].pod).toBeUndefined();
  expect(describeExperiment(experiment)).toMatchObject({ phase: 'Unknown', records: [] });
});

it('resolves peer selectors in a scheduled network experiment', () => {
  const schedule = {
    ...experiment,
    kind: 'Schedule',
    spec: {
      schedule: '0 1 * * *',
      type: 'NetworkChaos',
      networkChaos: {
        ...experiment.spec,
        action: 'delay',
        target: { mode: 'all', selector: { pods: { orders: ['db-0'] } } },
      },
    },
    status: { active: [{ name: 'delay-1' }] },
  };
  expect(describeExperiment(schedule)).toMatchObject({
    action: 'delay',
    phase: 'Active',
    duration: '10s',
    targets: [{ summary: 'shop: app=cart' }, { label: 'Peer', summary: 'orders/db-0' }],
  });
});

it('follows a scheduled workflow and extracts typed chaos templates, skipping orchestration nodes', () => {
  const workflow = {
    entry: 'start',
    templates: [
      { name: 'start', templateType: 'Serial', children: ['slow'], deadline: '2m' },
      { name: 'slow', templateType: 'IOChaos', ioChaos: experiment.spec },
    ],
  };
  const details = describeExperiment({
    ...experiment,
    kind: 'Workflow',
    spec: workflow,
    status: {
      conditions: [{ type: 'Accomplished', status: 'True' }],
      startTime: '2026-12-31T05:27:37Z',
      endTime: '2026-12-31T05:27:57Z',
    },
  });
  expect(details).toMatchObject({
    phase: 'Accomplished',
    deadline: '2m',
    duration: '20s',
    targets: [{ label: 'slow', summary: 'shop: app=cart' }],
  });
  const schedule = describeExperiment({
    ...experiment,
    kind: 'Schedule',
    spec: { type: 'Workflow', workflow },
  });
  expect(schedule.targets).toEqual(details.targets);
  expect(schedule.duration).toBe('—');
  expect(schedule.deadline).toBe('2m');
});

it('retains selector restrictions when there are no equality labels', () => {
  const selector = {
    annotationSelectors: { team: 'store' },
    fieldSelectors: { 'metadata.name': 'cart-0' },
    expressionSelectors: [{ key: 'env', operator: 'In', values: ['test', 'dev'] }],
    nodeSelectors: { role: 'worker' },
    nodes: ['worker-1'],
    podPhaseSelectors: ['Running'],
  };
  const details = describeExperiment({ ...experiment, spec: { selector } });
  expect(details.targets[0].summary).toBe(
    'shop: env In (test, dev), annotation team=store, field metadata.name=cart-0, node label role=worker, nodes: worker-1, phase: Running'
  );
});

it('visits reachable templates once, including a schedule inside a workflow', () => {
  const spec = {
    entry: 'start',
    templates: [
      { name: 'start', templateType: 'Task', conditionalBranches: [{ target: 'run' }] },
      { name: 'unused', templateType: 'PodChaos', podChaos: experiment.spec },
      {
        name: 'run',
        templateType: 'Schedule',
        children: ['start'],
        schedule: { type: 'PodChaos', podChaos: experiment.spec },
      },
    ],
  };
  expect(describeExperiment({ ...experiment, kind: 'Workflow', spec }).targets).toMatchObject([
    { label: 'run' },
  ]);
});

it('does not report recovery when selection succeeded but injection has not', () => {
  const status = {
    conditions: [
      { type: 'Selected', status: 'True' },
      { type: 'AllRecovered', status: 'True' },
    ],
    experiment: {
      desiredPhase: 'Run',
      containerRecords: [
        { id: 'shop/cart-0', phase: 'Not Injected', injectedCount: 0, recoveredCount: 0 },
      ],
    },
  };
  expect(describeExperiment({ ...experiment, status }).phase).toBe('Selected');
});

it.each([
  ['TimeChaos', { timeOffset: '-5m' }, 'Offset -5m'],
  ['StressChaos', { stressors: { cpu: { load: 80, workers: 2 } } }, 'CPU stress'],
  ['HTTPChaos', { target: 'Request', delay: '3s' }, 'Request delay'],
])('describes %s even though the CRD has no action field', (kind, spec, action) => {
  expect(describeExperiment({ ...experiment, kind, spec }).action).toBe(action);
});

it('keeps remote record evidence without creating links to local pods', () => {
  const result = describeExperiment({
    ...experiment,
    spec: { ...experiment.spec, remoteCluster: 'dr' },
    status: { experiment: { containerRecords: [{ id: 'shop/cart-0', phase: 'Injected' }] } },
  });
  expect(result.records[0].id).toBe('shop/cart-0');
  expect(result.records[0].pod).toBeUndefined();
  expect(result.targetSummary).toContain('dr');
});

it.each([
  ['Not Injected/Wait', 'Run', 'Injecting'],
  ['Not Injected/Wait', 'Stop', 'Injecting'],
  ['Injected/Wait', 'Stop', 'Recovering'],
  ['Injected/Wait', 'Run', 'Recovering'],
])(
  'uses the in-flight record %s even when the requested phase is %s',
  (phase, desiredPhase, expected) => {
    const status = {
      conditions: [
        { type: 'Selected', status: 'True' },
        { type: 'AllInjected', status: 'True' },
      ],
      experiment: { desiredPhase, containerRecords: [{ id: 'shop/cart-0', phase }] },
    };
    expect(describeExperiment({ ...experiment, kind: 'NetworkChaos', status }).phase).toBe(
      expected
    );
  }
);

it('does not report an unscheduled or aborted workflow as running or successful', () => {
  const workflow = { ...experiment, kind: 'Workflow', spec: { entry: 'start' } };
  const startTime = '2026-05-20T12:00:00Z';
  expect(
    describeExperiment({
      ...workflow,
      status: { startTime, conditions: [{ type: 'Scheduled', status: 'False' }] },
    }).phase
  ).toBe('Pending');
  const aborted = {
    ...workflow,
    metadata: {
      ...workflow.metadata,
      annotations: { 'workflow.chaos-mesh.org/abort': 'true' },
    },
  };
  expect(describeExperiment({ ...aborted, status: { startTime } }).phase).toBe('Aborting');
  expect(describeExperiment({ ...aborted, status: { startTime, endTime: startTime } }).phase).toBe(
    'Aborted'
  );
});

it('reports named containers in an embedded experiment and ignores them on pod actions', () => {
  const spec = { ...experiment.spec, containerNames: ['proxy'] };
  expect(describeExperiment({ ...experiment, spec }).targets[0].containerNames).toBeUndefined();
  const scheduled = describeExperiment({
    ...experiment,
    kind: 'Schedule',
    spec: { type: 'PodChaos', podChaos: { ...spec, action: 'container-kill' } },
  });
  expect(scheduled.targets[0].containerNames).toEqual(['proxy']);
  expect(scheduled.targetSummary).toContain('proxy');
});
