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
import { renderClusters } from './multiKueueConfigFormatters';

describe('renderClusters', () => {
  it('returns a dash when there are no clusters', () => {
    expect(renderClusters()).toBe('-');
    expect(renderClusters([])).toBe('-');
  });

  it('renders a single cluster', () => {
    expect(renderClusters(['worker1'])).toBe('worker1');
  });

  it('renders multiple clusters as a comma-separated list, preserving order', () => {
    expect(renderClusters(['worker-onprem', 'worker-aws', 'worker-gcp'])).toBe(
      'worker-onprem, worker-aws, worker-gcp'
    );
  });
});
