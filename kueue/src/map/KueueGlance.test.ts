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
import { AdmissionCheck } from '../resources/admissionCheck';
import { ClusterQueue } from '../resources/clusterQueue';
import { LocalQueue } from '../resources/localQueue';
import { Workload } from '../resources/workload';
import { getKueueGlanceLabels } from './KueueGlance';

function makeAdmissionCheck(overrides: {
  controllerName?: string;
  conditions?: { type: string; status: string }[];
}) {
  return new AdmissionCheck({
    apiVersion: 'kueue.x-k8s.io/v1beta2',
    kind: 'AdmissionCheck',
    metadata: { name: 'prov-check', uid: 'ac-1' } as any,
    spec:
      overrides.controllerName !== undefined
        ? { controllerName: overrides.controllerName }
        : undefined,
    status: overrides.conditions ? { conditions: overrides.conditions as any } : undefined,
  });
}

describe('getKueueGlanceLabels', () => {
  it('returns status and controller for an active AdmissionCheck', () => {
    const check = makeAdmissionCheck({
      controllerName: 'kueue.x-k8s.io/provisioning-request',
      conditions: [{ type: 'Active', status: 'True' }],
    });

    expect(getKueueGlanceLabels(check)).toEqual([
      'Status: Active',
      'Controller: kueue.x-k8s.io/provisioning-request',
    ]);
  });

  it('returns Inactive status for an inactive AdmissionCheck', () => {
    const check = makeAdmissionCheck({
      controllerName: 'example.com/check',
      conditions: [{ type: 'Active', status: 'False' }],
    });

    expect(getKueueGlanceLabels(check)).toEqual([
      'Status: Inactive',
      'Controller: example.com/check',
    ]);
  });

  it('falls back safely when AdmissionCheck status or controller is missing', () => {
    const check = makeAdmissionCheck({});

    expect(getKueueGlanceLabels(check)).toEqual(['Status: Unknown', 'Controller: -']);
  });

  it('returns status, blocker, and queue for a Workload', () => {
    const workload = new Workload({
      apiVersion: 'kueue.x-k8s.io/v1beta2',
      kind: 'Workload',
      metadata: { name: 'wl-1', namespace: 'team-a', uid: 'wl-uid' } as any,
      spec: { queueName: 'lq-a', podSets: [] },
      status: {
        conditions: [
          {
            type: 'QuotaReserved',
            status: 'False',
            reason: 'Pending',
            message: 'Insufficient quota',
          } as any,
        ],
      },
    });

    expect(getKueueGlanceLabels(workload)).toEqual([
      `Status: ${workload.statusDisplay}`,
      `Blocked on: ${workload.blockerStageDisplay}`,
      'Queue: lq-a',
    ]);
  });

  it('omits Blocked on for a Workload without a blocker', () => {
    const workload = new Workload({
      apiVersion: 'kueue.x-k8s.io/v1beta2',
      kind: 'Workload',
      metadata: { name: 'wl-admitted', namespace: 'team-a', uid: 'wl-uid-2' } as any,
      spec: { queueName: 'lq-a', podSets: [] },
      status: {
        conditions: [
          { type: 'QuotaReserved', status: 'True' } as any,
          { type: 'Admitted', status: 'True' } as any,
        ],
      },
    });

    expect(getKueueGlanceLabels(workload)).toEqual([
      `Status: ${workload.statusDisplay}`,
      'Queue: lq-a',
    ]);
  });

  it('returns status and workload counts for LocalQueue and ClusterQueue', () => {
    const localQueue = new LocalQueue({
      apiVersion: 'kueue.x-k8s.io/v1beta2',
      kind: 'LocalQueue',
      metadata: { name: 'lq-a', namespace: 'team-a', uid: 'lq-uid' } as any,
      spec: { clusterQueue: 'cq-a' },
      status: {
        pendingWorkloads: 2,
        admittedWorkloads: 1,
        conditions: [{ type: 'Active', status: 'True' } as any],
      },
    });

    const clusterQueue = new ClusterQueue({
      apiVersion: 'kueue.x-k8s.io/v1beta2',
      kind: 'ClusterQueue',
      metadata: { name: 'cq-a', uid: 'cq-uid' } as any,
      spec: {},
      status: {
        pendingWorkloads: 4,
        admittedWorkloads: 3,
        conditions: [{ type: 'Active', status: 'True' } as any],
      },
    });

    expect(getKueueGlanceLabels(localQueue)).toEqual([
      'Status: Active',
      'Pending: 2',
      'Admitted: 1',
    ]);
    expect(getKueueGlanceLabels(clusterQueue)).toEqual([
      'Status: Active',
      'Pending: 4',
      'Admitted: 3',
    ]);
  });

  it('returns null for non-Kueue objects', () => {
    expect(getKueueGlanceLabels({ kind: 'Pod', metadata: { name: 'pod-1' } })).toBeNull();
    expect(getKueueGlanceLabels(null)).toBeNull();
    expect(getKueueGlanceLabels(undefined)).toBeNull();
  });
});
