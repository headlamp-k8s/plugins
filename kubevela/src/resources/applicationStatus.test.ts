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

import { describe, expect, it } from 'vitest';
import {
  getApplicationPhaseLevel,
  getComponentRows,
  getHealthSummary,
  getStepDuration,
  getStepPhaseLevel,
  getStepRows,
  KubeVelaApplication,
} from './applicationStatus';

function makeApp(overrides: Partial<KubeVelaApplication>): KubeVelaApplication {
  return {
    apiVersion: 'core.oam.dev/v1beta1',
    kind: 'Application',
    metadata: { name: 'shop', namespace: 'demo', uid: '1', creationTimestamp: '' },
    spec: {},
    ...overrides,
  } as KubeVelaApplication;
}

describe('getComponentRows', () => {
  it('lists a component that has no status yet without claiming it is unhealthy', () => {
    const rows = getComponentRows(
      makeApp({
        spec: { components: [{ name: 'web', type: 'webservice', traits: [{ type: 'scaler' }] }] },
      })
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].healthy).toBeUndefined();
    expect(rows[0].namespace).toBe('demo');
    expect(rows[0].traits).toEqual([{ type: 'scaler' }]);
  });

  it('returns one row per cluster the component is deployed to', () => {
    const rows = getComponentRows(
      makeApp({
        spec: { components: [{ name: 'web', type: 'webservice' }] },
        status: {
          services: [
            { name: 'web', healthy: true },
            { name: 'web', cluster: 'prod', namespace: 'live', healthy: false, message: '0/1' },
          ],
        },
      })
    );

    expect(rows.map(row => [row.cluster, row.namespace, row.healthy, row.message])).toEqual([
      ['local', 'demo', true, ''],
      ['prod', 'live', false, '0/1'],
    ]);
  });
});

describe('getStepRows', () => {
  it('puts sub-steps right after their parent step', () => {
    const rows = getStepRows(
      makeApp({
        status: {
          workflow: {
            steps: [
              { id: 'a', name: 'group', subSteps: [{ id: 'b', name: 'child' }] },
              { id: 'c', name: 'last' },
            ],
          },
        },
      })
    );

    expect(rows.map(row => [row.name, row.isSubStep])).toEqual([
      ['group', false],
      ['child', true],
      ['last', false],
    ]);
  });

  it('does not add the spec sub-steps of a forEach group as pending', () => {
    const rows = getStepRows(
      makeApp({
        spec: {
          workflow: {
            steps: [
              {
                name: 'rollout',
                type: 'step-group',
                forEach: { items: ['a'] },
                subSteps: [{ name: 'deploy', type: 'apply-object' }],
              },
            ],
          },
        },
        status: {
          workflow: {
            steps: [
              {
                id: 'a',
                name: 'rollout',
                phase: 'succeeded',
                subSteps: [{ id: 'b', name: 'rollout-0-deploy', phase: 'succeeded' }],
              },
            ],
          },
        },
      })
    );

    expect(rows.map(row => row.name)).toEqual(['rollout', 'rollout-0-deploy']);
  });

  it('returns no rows before the workflow starts', () => {
    expect(getStepRows(makeApp({}))).toEqual([]);
  });
});

describe('getStepRows for steps that have not started', () => {
  it('adds steps and sub-steps from the spec as pending', () => {
    const rows = getStepRows(
      makeApp({
        spec: {
          workflow: {
            steps: [
              {
                name: 'group',
                type: 'step-group',
                subSteps: [
                  { name: 'one', type: 'apply-component' },
                  { name: 'two', type: 'apply-component' },
                ],
              },
              { name: 'live', type: 'apply-component' },
            ],
          },
        },
        status: {
          workflow: {
            steps: [
              {
                id: 'a',
                name: 'group',
                phase: 'running',
                subSteps: [{ id: 'b', name: 'one', phase: 'succeeded' }],
              },
            ],
          },
        },
      })
    );

    expect(rows.map(row => [row.name, row.phase, row.isSubStep])).toEqual([
      ['group', 'running', false],
      ['one', 'succeeded', true],
      ['two', 'pending', true],
      ['live', 'pending', false],
    ]);
  });
});

describe('getHealthSummary', () => {
  it('counts components that are not deployed yet as not healthy', () => {
    const components = [
      { name: 'api', type: 'webservice' },
      { name: 'live', type: 'webservice' },
    ];
    const services = [{ name: 'api', healthy: true }];
    expect(getHealthSummary(makeApp({ spec: { components }, status: { services } }))).toBe('1/2');
    expect(getHealthSummary(makeApp({}))).toBe('-');
  });
});

describe('phase levels', () => {
  it('maps application phases', () => {
    expect(getApplicationPhaseLevel('running')).toBe('success');
    expect(getApplicationPhaseLevel('workflowFailed')).toBe('error');
    expect(getApplicationPhaseLevel('workflowSuspending')).toBe('warning');
    expect(getApplicationPhaseLevel(undefined)).toBe('');
  });

  it('maps workflow step phases', () => {
    expect(getStepPhaseLevel('succeeded')).toBe('success');
    expect(getStepPhaseLevel('failed')).toBe('error');
    expect(getStepPhaseLevel('running')).toBe('warning');
    expect(getStepPhaseLevel('skipped')).toBe('');
  });
});

describe('getStepDuration', () => {
  it.each([
    ['2026-12-13T10:00:00Z', '2026-12-13T10:00:00Z', '0s'],
    ['2026-12-13T10:00:00Z', '2026-12-13T10:00:42Z', '42s'],
    ['2026-12-13T10:00:00Z', '2026-12-13T10:02:00Z', '2m'],
    ['2026-12-13T10:00:00Z', '2026-12-13T11:01:05Z', '1h 1m 5s'],
    ['2026-12-13T10:00:00Z', null, '-'],
  ])('formats %s to %s as %s', (firstExecuteTime, lastExecuteTime, expected) => {
    expect(getStepDuration({ id: 'a', firstExecuteTime, lastExecuteTime })).toBe(expected);
  });

  it('shows no duration for a step waiting to be resumed', () => {
    const time = '2026-12-13T10:00:00Z';
    expect(
      getStepDuration({
        id: 'a',
        phase: 'suspending',
        firstExecuteTime: time,
        lastExecuteTime: time,
      })
    ).toBe('-');
  });
});
