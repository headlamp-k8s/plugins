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
  renderManagedResources,
  renderParameters,
  renderPodSetMergePolicy,
  renderPodSetUpdates,
  renderProvisioningClassName,
  renderRetryStrategy,
} from './provisioningRequestConfigFormatters';

describe('renderProvisioningClassName', () => {
  it('returns a dash when missing', () => {
    expect(renderProvisioningClassName()).toBe('-');
    expect(renderProvisioningClassName('')).toBe('-');
  });

  it('returns the class name when present', () => {
    expect(renderProvisioningClassName('check-capacity.autoscaling.x-k8s.io')).toBe(
      'check-capacity.autoscaling.x-k8s.io'
    );
  });
});

describe('renderManagedResources', () => {
  it('reads an empty list as all resources, as Kueue does', () => {
    expect(renderManagedResources()).toBe('All resources');
    expect(renderManagedResources([])).toBe('All resources');
  });

  it('renders a comma-separated list', () => {
    expect(renderManagedResources(['nvidia.com/gpu', 'cpu', 'memory'])).toBe(
      'nvidia.com/gpu, cpu, memory'
    );
  });
});

describe('renderRetryStrategy', () => {
  it('returns a dash when there is no retry strategy', () => {
    expect(renderRetryStrategy()).toBe('-');
  });

  it('returns a dash when the retry strategy has no fields set', () => {
    expect(renderRetryStrategy({})).toBe('-');
  });

  it('renders only the fields that are present', () => {
    expect(renderRetryStrategy({ backoffLimitCount: 2 })).toBe('limit: 2');
  });

  it('renders all fields when fully specified', () => {
    expect(
      renderRetryStrategy({ backoffLimitCount: 2, backoffBaseSeconds: 60, backoffMaxSeconds: 1800 })
    ).toBe('limit: 2, base: 60s, max: 1800s');
  });

  it('renders backoffLimitCount of zero, not treating it as missing', () => {
    expect(renderRetryStrategy({ backoffLimitCount: 0 })).toBe('limit: 0');
  });
});

describe('renderPodSetMergePolicy', () => {
  it('returns a dash when missing', () => {
    expect(renderPodSetMergePolicy()).toBe('-');
  });

  it('returns the policy when present', () => {
    expect(renderPodSetMergePolicy('IdenticalWorkloadSchedulingRequirements')).toBe(
      'IdenticalWorkloadSchedulingRequirements'
    );
  });
});

describe('renderParameters', () => {
  it('returns a dash when there are no parameters', () => {
    expect(renderParameters()).toBe('-');
    expect(renderParameters({})).toBe('-');
  });

  it('renders the parameters as sorted key=value pairs', () => {
    expect(renderParameters({ ValidUntilSeconds: '60', BookingExpiration: '10m' })).toBe(
      'BookingExpiration=10m, ValidUntilSeconds=60'
    );
  });
});

describe('renderPodSetUpdates', () => {
  it('returns a dash when there are no pod set updates', () => {
    expect(renderPodSetUpdates()).toBe('-');
    expect(renderPodSetUpdates({})).toBe('-');
    expect(renderPodSetUpdates({ nodeSelector: [] })).toBe('-');
  });

  it('renders each node selector with the ProvisioningClass detail it reads', () => {
    expect(
      renderPodSetUpdates({
        nodeSelector: [
          { key: 'cloud.example.com/node-pool', valueFromProvisioningClassDetail: 'NodePoolName' },
          { key: 'cloud.example.com/zone', valueFromProvisioningClassDetail: 'Zone' },
        ],
      })
    ).toBe('cloud.example.com/node-pool from NodePoolName, cloud.example.com/zone from Zone');
  });
});
