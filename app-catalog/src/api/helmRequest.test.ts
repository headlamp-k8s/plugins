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

const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request: mockRequest },
  getHeadlampAPIHeaders: () => ({ 'X-Headlamp': 'yes' }),
}));

import { helmRequest } from './helmRequest';
import { createRelease, fetchChart, getActionStatus, upgradeRelease } from './releases';
import { addRepository } from './repository';

describe('helmRequest', () => {
  beforeEach(() => {
    mockRequest.mockReset().mockResolvedValue(new Response('{"message":"success"}'));
  });

  it('reads the body as text and returns the parsed JSON', async () => {
    await expect(helmRequest('/helm/charts', { method: 'GET' })).resolves.toEqual({
      message: 'success',
    });
    expect(mockRequest).toHaveBeenCalledWith('/helm/charts', {
      method: 'GET',
      headers: { 'X-Headlamp': 'yes' },
      isJSON: false,
    });
  });

  it('rejects with the error ApiProxy builds from the text body', async () => {
    const error = new Error('Bad Gateway - failed (reference: 0123456789abcdef)');
    mockRequest.mockRejectedValue(error);

    await expect(helmRequest('/helm/repositories', { method: 'POST' })).rejects.toBe(error);
  });

  it('polls uninstall status for the requested namespace while retaining the legacy call', async () => {
    await getActionStatus('web', 'uninstall', 'team-a');
    expect(mockRequest).toHaveBeenLastCalledWith(
      '/helm/action/status?name=web&action=uninstall&namespace=team-a',
      expect.objectContaining({ method: 'GET' })
    );
    await getActionStatus('web', 'uninstall');
    expect(mockRequest).toHaveBeenLastCalledWith(
      '/helm/action/status?name=web&action=uninstall',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it.each([
    [
      'addRepository',
      () => addRepository('example', 'https://charts.example/'),
      'POST',
      '/helm/repositories',
    ],
    ['fetchChart', () => fetchChart('nginx'), 'GET', '/helm/charts?filter=nginx'],
    [
      'createRelease',
      () => createRelease('web', 'default', '', 'example/nginx', '1.0.0', 'install web'),
      'POST',
      '/helm/release/install?namespace=default',
    ],
    [
      'upgradeRelease',
      () => upgradeRelease('web', 'default', '', 'example/nginx', 'upgrade web', '1.0.1'),
      'PUT',
      '/helm/releases/upgrade?name=web&namespace=default',
    ],
  ])('%s reads the body as text', async (_name, call, method, path) => {
    await expect(call()).resolves.toEqual({ message: 'success' });
    expect(mockRequest).toHaveBeenCalledWith(
      path,
      expect.objectContaining({ method, isJSON: false })
    );
  });
});
