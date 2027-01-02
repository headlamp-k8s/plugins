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

import { beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn(async () => ({ data: [] })));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ ApiProxy: { request } }));

import { fetchOpencostData } from './request';

describe('fetchOpencostData', () => {
  beforeEach(() => request.mockClear());

  it.each([
    ['pod', 'namespace,pod'],
    ['deployment', 'namespace,deployment'],
    ['service', 'namespace,service'],
    ['namespace', 'namespace'],
    ['node', 'node'],
  ])('aggregates %s costs by %s', async (resource, aggregate) => {
    await fetchOpencostData('opencost', 'opencost:http-ui', '7d', resource, true);

    expect(request).toHaveBeenCalledWith(
      expect.stringContaining(`&aggregate=${aggregate}&`),
      undefined
    );
  });
});
