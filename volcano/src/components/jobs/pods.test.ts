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

import {
  areAllJobPodsUnscheduled,
  getJobPodIssues,
  groupJobPodIssues,
  type JobPodIssue,
} from './pods';

function makeIssue({
  podName,
  containerName,
  reason,
  message,
}: {
  podName: string;
  containerName?: string;
  reason: string;
  message?: string;
}): JobPodIssue {
  return {
    pod: { metadata: { name: podName } } as JobPodIssue['pod'],
    podName,
    containerName,
    reason,
    message,
  };
}

type TestPod = JobPodIssue['pod'];

const gangMessage =
  'Pod volcano-lab/gang-too-big-worker-0 can possibly be assigned to volcano-dev-worker2, once minAvailable is satisfied';

function makePod({
  name,
  nodeName,
  reason,
  conditions = [],
}: {
  name: string;
  nodeName?: string;
  reason: string;
  conditions?: Array<{ type: string; status: string; reason?: string; message?: string }>;
}): TestPod {
  return {
    metadata: { name },
    spec: { nodeName },
    status: { conditions },
    getName: () => name,
    getDetailedStatus: () => ({ reason, message: undefined }),
  } as unknown as TestPod;
}

function makeUnscheduledPod(name: string, conditionReason = 'Schedulable') {
  return makePod({
    name,
    reason: 'Pending',
    conditions: [
      { type: 'PodScheduled', status: 'False', reason: conditionReason, message: gangMessage },
    ],
  });
}

describe('getJobPodIssues', () => {
  it("reports a never-scheduled pod with Volcano's PodScheduled message", () => {
    const podIssues = getJobPodIssues([makeUnscheduledPod('gang-too-big-worker-0')]);

    expect(podIssues).toHaveLength(1);
    expect(podIssues[0]).toMatchObject({
      podName: 'gang-too-big-worker-0',
      reason: 'Unschedulable',
      message: gangMessage,
    });
    expect(podIssues[0].containerName).toBeUndefined();
  });

  it('uses the same reason whether Volcano marks the condition Schedulable or Unschedulable', () => {
    const podIssues = getJobPodIssues([
      makeUnscheduledPod('job-worker-0', 'Schedulable'),
      makeUnscheduledPod('job-worker-1', 'Unschedulable'),
    ]);

    expect(podIssues.map(issue => issue.reason)).toEqual(['Unschedulable', 'Unschedulable']);
  });

  it('ignores a scheduled running pod', () => {
    const podIssues = getJobPodIssues([
      makePod({
        name: 'job-worker-0',
        nodeName: 'volcano-dev-worker',
        reason: 'Running',
        conditions: [{ type: 'PodScheduled', status: 'True' }],
      }),
    ]);

    expect(podIssues).toEqual([]);
  });

  it('ignores a pending pod that already has a node assigned', () => {
    const podIssues = getJobPodIssues([
      makePod({
        name: 'job-worker-0',
        nodeName: 'volcano-dev-worker',
        reason: 'Pending',
        conditions: [{ type: 'PodScheduled', status: 'False', message: gangMessage }],
      }),
    ]);

    expect(podIssues).toEqual([]);
  });

  it('groups unscheduled pods that share the same message', () => {
    const groupedIssues = groupJobPodIssues(
      getJobPodIssues([
        makeUnscheduledPod('gang-too-big-worker-0'),
        makeUnscheduledPod('gang-too-big-worker-1'),
      ])
    );

    expect(groupedIssues).toHaveLength(1);
    expect(groupedIssues[0].reason).toBe('Unschedulable');
    expect(groupedIssues[0].message).toBe(gangMessage);
    expect(groupedIssues[0].pods.map(pod => pod.podName)).toEqual([
      'gang-too-big-worker-0',
      'gang-too-big-worker-1',
    ]);
  });
});

describe('areAllJobPodsUnscheduled', () => {
  it('returns true when no pod has a node assigned', () => {
    expect(
      areAllJobPodsUnscheduled([
        makeUnscheduledPod('job-worker-0'),
        makeUnscheduledPod('job-worker-1'),
      ])
    ).toBe(true);
  });

  it('returns false when any pod has a node assigned', () => {
    expect(
      areAllJobPodsUnscheduled([
        makeUnscheduledPod('job-worker-0'),
        makePod({ name: 'job-worker-1', nodeName: 'volcano-dev-worker', reason: 'Running' }),
      ])
    ).toBe(false);
  });

  it('returns false when there are no pods', () => {
    expect(areAllJobPodsUnscheduled([])).toBe(false);
  });
});

describe('groupJobPodIssues', () => {
  it('groups issues with the same reason and message', () => {
    const groupedIssues = groupJobPodIssues([
      makeIssue({
        podName: 'job-worker-0',
        containerName: 'main',
        reason: 'ImagePullBackOff',
        message: 'failed to pull image',
      }),
      makeIssue({
        podName: 'job-worker-1',
        containerName: 'main',
        reason: 'ImagePullBackOff',
        message: 'failed to pull image',
      }),
    ]);

    expect(groupedIssues).toHaveLength(1);
    expect(groupedIssues[0].pods.map(pod => pod.podName)).toEqual(['job-worker-0', 'job-worker-1']);
    expect(groupedIssues[0].containerNames).toEqual(['main']);
  });

  it('keeps issues separate when messages differ', () => {
    const groupedIssues = groupJobPodIssues([
      makeIssue({
        podName: 'job-worker-0',
        containerName: 'main',
        reason: 'ImagePullBackOff',
        message: 'failed to pull image',
      }),
      makeIssue({
        podName: 'job-worker-1',
        containerName: 'main',
        reason: 'ImagePullBackOff',
        message: 'pull access denied',
      }),
    ]);

    expect(groupedIssues).toHaveLength(2);
  });

  it('keeps issues separate when reasons differ', () => {
    const groupedIssues = groupJobPodIssues([
      makeIssue({
        podName: 'job-worker-0',
        containerName: 'main',
        reason: 'ErrImagePull',
        message: 'failed to pull image',
      }),
      makeIssue({
        podName: 'job-worker-1',
        containerName: 'main',
        reason: 'ImagePullBackOff',
        message: 'failed to pull image',
      }),
    ]);

    expect(groupedIssues).toHaveLength(2);
  });

  it('deduplicates pod names and container names within a group', () => {
    const repeatedIssue = makeIssue({
      podName: 'job-worker-0',
      containerName: 'main',
      reason: 'CreateContainerConfigError',
      message: 'secret not found',
    });

    const groupedIssues = groupJobPodIssues([repeatedIssue, repeatedIssue]);

    expect(groupedIssues).toHaveLength(1);
    expect(groupedIssues[0].pods.map(pod => pod.podName)).toEqual(['job-worker-0']);
    expect(groupedIssues[0].containerNames).toEqual(['main']);
  });

  it('ignores missing container names when building grouped container lists', () => {
    const groupedIssues = groupJobPodIssues([
      makeIssue({
        podName: 'job-worker-0',
        reason: 'Unschedulable',
        message: '0/1 nodes are available',
      }),
      makeIssue({
        podName: 'job-worker-1',
        reason: 'Unschedulable',
        message: '0/1 nodes are available',
      }),
    ]);

    expect(groupedIssues).toHaveLength(1);
    expect(groupedIssues[0].containerNames).toEqual([]);
    expect(groupedIssues[0].pods.map(pod => pod.podName)).toEqual(['job-worker-0', 'job-worker-1']);
  });
});
