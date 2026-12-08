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
import { isKedaInstalled } from './isKedaInstalled';

const mockRequest = vi.hoisted(() => vi.fn());

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: {
    request: mockRequest,
  },
}));

describe('isKedaInstalled', () => {
  beforeEach(() => {
    mockRequest.mockReset();
  });

  it('probes the active cluster when no cluster is specified', async () => {
    mockRequest.mockResolvedValue({ resources: [] });

    await expect(isKedaInstalled()).resolves.toBe(true);
    expect(mockRequest).toHaveBeenCalledWith('/apis/keda.sh/v1alpha1', { method: 'GET' });
  });

  it('forwards the target cluster when probing a specific cluster', async () => {
    mockRequest.mockResolvedValue({ resources: [] });

    await expect(isKedaInstalled('kind-keda-second')).resolves.toBe(true);
    expect(mockRequest).toHaveBeenCalledWith('/apis/keda.sh/v1alpha1', {
      method: 'GET',
      cluster: 'kind-keda-second',
    });
  });
});
