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
  escapePrometheusLabelValue,
  getTimeRangeAndStepSize,
  isArgoCDApplication,
  jobPodNamePattern,
  supportsPrometheusMetrics,
} from './util';

beforeAll(async () => {
  global.TextEncoder = require('util').TextEncoder;
  global.TextDecoder = require('util').TextDecoder;
});

describe('getTimeRangeAndStepSize', () => {
  // Mock the current timestamp for consistent testing
  const mockNow = 1700000000;
  const day = 86400; // seconds in a day

  beforeEach(() => {
    vitest.spyOn(Date, 'now').mockImplementation(() => mockNow * 1000);
  });

  afterEach(() => {
    vitest.restoreAllMocks();
  });

  test.each([
    ['10m', 'medium', { from: mockNow - 600, to: mockNow, step: 2 }],
    ['30m', 'medium', { from: mockNow - 1800, to: mockNow, step: 7 }],
    ['3h', 'medium', { from: mockNow - 10800, to: mockNow, step: 43 }],
    ['24h', 'medium', { from: mockNow - day, to: mockNow, step: 345 }],
    [
      'today',
      'medium',
      {
        from: mockNow - (mockNow % day),
        to: mockNow,
        step: Math.max(
          Math.floor(((mockNow - (mockNow - (mockNow % day))) * 1000) / 250 / 1000),
          1
        ),
      },
    ],
    [
      'yesterday',
      'medium',
      {
        from: mockNow - (mockNow % day) - day,
        to: mockNow - (mockNow % day),
        step: 345,
      },
    ],
    ['week', 'medium', { from: mockNow - 7 * day, to: mockNow, step: 2419 }],
    [
      'lastweek',
      'medium',
      {
        from: mockNow - 14 * day,
        to: mockNow - 7 * day,
        step: 2419,
      },
    ],

    // Different resolutions with same interval
    ['1h', 'low', { from: mockNow - 3600, to: mockNow, step: 36 }], // timeRange / 100
    ['1h', 'medium', { from: mockNow - 3600, to: mockNow, step: 14 }], // timeRange / 250
    ['1h', 'high', { from: mockNow - 3600, to: mockNow, step: 4 }], // timeRange / 750

    // Fixed step sizes with same interval
    ['1h', '30s', { from: mockNow - 3600, to: mockNow, step: 30 }],
    ['1h', '15m', { from: mockNow - 3600, to: mockNow, step: 900 }],
    ['1h', '1h', { from: mockNow - 3600, to: mockNow, step: 3600 }],

    // Edge cases
    ['1m', 'medium', { from: mockNow - 60, to: mockNow, step: 1 }], // Minimum step size is 1
    ['14d', 'medium', { from: mockNow - 14 * day, to: mockNow, step: 4838 }], // Large time range
    [
      'invalid', // Falls back to 10 minutes interval
      'medium',
      {
        from: mockNow - 600,
        to: mockNow,
        step: 2,
      },
    ],
    [
      '1h',
      'invalid', // Falls back to medium resolution
      { from: mockNow - 3600, to: mockNow, step: 14 },
    ],
  ])(
    'should return correct timeRange and stepSize for %s interval and %s resolution',
    (interval, resolution, expected) => {
      const result = getTimeRangeAndStepSize(interval, resolution);
      expect(result).toEqual(expected);
    }
  );

  test('should handle different timestamps correctly', () => {
    // Test with a specific timestamp
    const specificTime = 1600000000;
    vitest.spyOn(Date, 'now').mockImplementation(() => specificTime * 1000);

    const result = getTimeRangeAndStepSize('1h', 'medium');
    expect(result).toEqual({
      from: specificTime - 3600,
      to: specificTime,
      step: 14,
    });
  });
});

describe('supportsPrometheusMetrics', () => {
  const shop = { name: 'default', namespace: 'shop' };

  test.each([
    ['Workflow', 'tinkerbell.org/v1alpha1'],
    ['Machine', 'bmc.tinkerbell.org/v1alpha1'],
    ['Job', 'bmc.tinkerbell.org/v1alpha1'],
    ['Task', 'bmc.tinkerbell.org/v1alpha1'],
  ])('supports Tinkerbell %s in %s', (kind, apiVersion) => {
    expect(supportsPrometheusMetrics({ kind, apiVersion })).toBe(true);
  });

  test.each(['Hardware', 'Template', 'WorkflowRuleSet'])('does not invent metrics for %s', kind => {
    expect(supportsPrometheusMetrics({ kind, apiVersion: 'tinkerbell.org/v1alpha1' })).toBe(false);
  });

  test.each([
    ['supports Pods', { kind: 'Pod', jsonData: { kind: 'Pod', apiVersion: 'v1' } }, true],
    [
      'supports Kubernetes Jobs',
      { kind: 'Job', jsonData: { kind: 'Job', apiVersion: 'batch/v1' } },
      true,
    ],
    [
      'rejects non-Kubernetes Jobs with same kind',
      { kind: 'Job', jsonData: { kind: 'Job', apiVersion: 'batch.volcano.sh/v1alpha1' } },
      false,
    ],
    [
      'supports CronJobs through the shared allowlist',
      { kind: 'CronJob', jsonData: { kind: 'CronJob', apiVersion: 'batch/v1' } },
      true,
    ],
    [
      'supports ScaledObjects from known supported kinds',
      { kind: 'ScaledObject', jsonData: { kind: 'ScaledObject', apiVersion: 'keda.sh/v1alpha1' } },
      true,
    ],
    [
      'supports Volcano Queues',
      { kind: 'Queue', jsonData: { kind: 'Queue', apiVersion: 'scheduling.volcano.sh/v1beta1' } },
      true,
    ],
    [
      'rejects non-Volcano Queues with same kind',
      { kind: 'Queue', jsonData: { kind: 'Queue', apiVersion: 'example.com/v1' } },
      false,
    ],
    ['rejects Queues without apiVersion', { kind: 'Queue', jsonData: { kind: 'Queue' } }, false],
    [
      'supports Argo CD Applications when the chart UI is available',
      {
        kind: 'Application',
        jsonData: { kind: 'Application', apiVersion: 'argoproj.io/v1alpha1' },
      },
      true,
    ],
    [
      'rejects non-Argo Applications with the same kind',
      { kind: 'Application', jsonData: { kind: 'Application', apiVersion: 'example.com/v1' } },
      false,
    ],
    [
      'supports Kueue ClusterQueues',
      {
        kind: 'ClusterQueue',
        jsonData: { kind: 'ClusterQueue', apiVersion: 'kueue.x-k8s.io/v1beta2' },
      },
      true,
    ],
    [
      'rejects non-Kueue ClusterQueues with the same kind',
      { kind: 'ClusterQueue', jsonData: { kind: 'ClusterQueue', apiVersion: 'example.com/v1' } },
      false,
    ],
    [
      'supports Knative Brokers',
      {
        kind: 'Broker',
        jsonData: { kind: 'Broker', apiVersion: 'eventing.knative.dev/v1', metadata: shop },
      },
      true,
    ],
    [
      'rejects Knative kinds without metrics',
      {
        kind: 'EventType',
        jsonData: { kind: 'EventType', apiVersion: 'eventing.knative.dev/v1beta3', metadata: shop },
      },
      false,
    ],
    ['rejects unknown kinds', { kind: 'VolcanoJob', jsonData: { kind: 'VolcanoJob' } }, false],
    ['rejects missing resources', undefined, false],
  ])('%s', (_, resource, expected) => {
    expect(supportsPrometheusMetrics(resource)).toBe(expected);
  });
});

describe('escapePrometheusLabelValue', () => {
  test('escapes backslashes, quotes and line breaks', () => {
    expect(escapePrometheusLabelValue('a\\b"c\nd')).toBe('a\\\\b\\"c\\nd');
  });

  test('leaves other values unchanged', () => {
    expect(escapePrometheusLabelValue('catch-all.shop')).toBe('catch-all.shop');
  });
});

describe('isArgoCDApplication', () => {
  test.each([
    [
      'recognizes the Argo CD Application CRD',
      {
        kind: 'Application',
        jsonData: { kind: 'Application', apiVersion: 'argoproj.io/v1alpha1' },
      },
      true,
    ],
    [
      'rejects another Application kind',
      { kind: 'Application', jsonData: { kind: 'Application', apiVersion: 'example.com/v1' } },
      false,
    ],
    ['rejects an Application without an API version', { kind: 'Application' }, false],
  ])('%s', (_, resource, expected) => {
    expect(isArgoCDApplication(resource)).toBe(expected);
  });
});

describe('jobPodNamePattern', () => {
  // PromQL regex matchers are fully anchored.
  const matches = (pattern: string, pod: string) => new RegExp(`^(?:${pattern})$`).test(pod);
  const job = (name: string, completionMode = 'NonIndexed') => ({
    apiVersion: 'batch/v1',
    kind: 'Job',
    metadata: { name },
    spec: { completionMode },
  });
  const cronJob = (name: string, completionMode = 'NonIndexed') => ({
    apiVersion: 'batch/v1',
    kind: 'CronJob',
    metadata: { name },
    spec: { jobTemplate: { spec: { completionMode } } },
  });

  it.each([
    ['a Job', job('pi'), 'pi-5rwd7'],
    ['an Indexed Job', job('pi', 'Indexed'), 'pi-12-5rwd7'],
    ['a Job created by a CronJob', cronJob('hello'), 'hello-29012345-x7bqz'],
    ['an Indexed Job created by a CronJob', cronJob('hello', 'Indexed'), 'hello-29012345-0-x7bqz'],
    // A CronJob's template can change completion mode, while its existing Jobs keep theirs.
    [
      'an Indexed Job created by a CronJob that is no longer Indexed',
      cronJob('hello'),
      'hello-29012345-0-x7bqz',
    ],
    [
      'a Job created by a CronJob that is now Indexed',
      cronJob('hello', 'Indexed'),
      'hello-29012345-x7bqz',
    ],
    ['a Job with a dot in its name', job('batch.v1'), 'batch.v1-x7bqz'],
  ])('matches the pods of %s', (_, resource, pod) => {
    expect(matches(jobPodNamePattern(resource.kind as 'Job' | 'CronJob', resource), pod)).toBe(
      true
    );
  });

  it.each([
    ['a Deployment named with the Job as prefix', job('pi'), 'pi-web-7d9f8b6c5-x7bqz'],
    ['a Job named with the Job as prefix', job('pi'), 'pi-report-x7bqz'],
    ['a numbered Job named with the Job as prefix', job('pi'), 'pi-2-x7bqz'],
    [
      'a Deployment named with the CronJob as prefix',
      cronJob('hello'),
      'hello-web-7d9f8b6c5-x7bqz',
    ],
    ['a CronJob named with the CronJob as prefix', cronJob('hello'), 'hello-web-29012345-x7bqz'],
    [
      'a numbered CronJob named with the CronJob as prefix',
      cronJob('hello'),
      'hello-2-29012345-x7bqz',
    ],
    ['a Job with the CronJob name', cronJob('hello'), 'hello-x7bqz'],
    // A dot in a name is a regex wildcard unless it's escaped.
    ['a Job named like a dotted Job', job('batch.v1'), 'batch-v1-x7bqz'],
    [
      'a CronJob named like a dotted CronJob',
      cronJob('nightly.backup'),
      'nightly-backup-29012345-x7bqz',
    ],
  ])('does not match the pods of %s', (_, resource, pod) => {
    expect(matches(jobPodNamePattern(resource.kind as 'Job' | 'CronJob', resource), pod)).toBe(
      false
    );
  });
});
