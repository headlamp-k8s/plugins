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
import { deriveKubeflowMapStatus } from './mapStatus';
import type { TrainJobClass } from './resources/trainJob';

describe('deriveKubeflowMapStatus', () => {
  it('derives Notebook status from jsonData', () => {
    expect(
      deriveKubeflowMapStatus('Notebook', {
        jsonData: {
          status: { readyReplicas: 1, conditions: [{ type: 'Running', status: 'True' }] },
        },
      })
    ).toBe('success');

    expect(
      deriveKubeflowMapStatus('Notebook', {
        jsonData: {
          metadata: { annotations: { 'kubeflow-resource-stopped': '2026-01-01T00:00:00Z' } },
          status: { readyReplicas: 0 },
        },
      })
    ).toBeUndefined();
  });

  it('derives Profile status from Ready condition', () => {
    expect(
      deriveKubeflowMapStatus('Profile', {
        status: { conditions: [{ type: 'Ready', status: 'True' }] },
      })
    ).toBe('success');

    expect(
      deriveKubeflowMapStatus('Profile', {
        status: { conditions: [{ type: 'Ready', status: 'False' }] },
      })
    ).toBe('error');
  });

  it('derives Katib Experiment status from latestCondition or conditions', () => {
    expect(
      deriveKubeflowMapStatus('Experiment', {
        latestCondition: { type: 'Succeeded', status: 'True' },
      })
    ).toBe('success');

    expect(
      deriveKubeflowMapStatus('Experiment', {
        status: { conditions: [{ type: 'Failed', status: 'True' }] },
      })
    ).toBe('error');
  });

  it('derives Pipeline status', () => {
    expect(
      deriveKubeflowMapStatus('Pipeline', {
        status: { conditions: [{ type: 'Ready', status: 'True' }] },
      })
    ).toBe('success');

    expect(
      deriveKubeflowMapStatus('Pipeline', {
        status: { phase: 'Failed' },
      })
    ).toBe('error');
  });

  it('derives SparkApplication status', () => {
    expect(
      deriveKubeflowMapStatus('SparkApplication', {
        status: { applicationState: { state: 'RUNNING' } },
      })
    ).toBe('success');

    expect(
      deriveKubeflowMapStatus('SparkApplication', {
        status: { applicationState: { state: 'FAILED' } },
      })
    ).toBe('error');
  });

  it.each([
    ['suspended by spec', true, [], 'warning'],
    ['suspended by condition', false, [{ type: 'Suspended', status: 'True' }], 'warning'],
    ['failed', false, [{ type: 'Failed', status: 'True' }], 'error'],
    [
      'complete after a resume',
      false,
      [
        { type: 'Suspended', status: 'False' },
        { type: 'Complete', status: 'True' },
      ],
      'success',
    ],
    ['running without conditions', false, [], undefined],
    ['running after a resume', false, [{ type: 'Suspended', status: 'False' }], undefined],
  ])('derives the status of a TrainJob that is %s', (_state, suspended, conditions, expected) => {
    const job = { suspended, conditions } as unknown as TrainJobClass;
    expect(deriveKubeflowMapStatus('TrainJob', job)).toBe(expected);
  });

  it('returns undefined for PodDefault or missing items', () => {
    expect(deriveKubeflowMapStatus('PodDefault', { metadata: { name: 'd1' } })).toBeUndefined();
    expect(deriveKubeflowMapStatus('Notebook', null)).toBeUndefined();
  });
});
