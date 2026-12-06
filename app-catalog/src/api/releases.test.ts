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

import { expect, it, vi } from 'vitest';
import { listReleases, listSupersededReleases } from './releases';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request },
  getHeadlampAPIHeaders: () => ({}),
}));

it('requests all Helm release states for status filtering', async () => {
  await listReleases();
  expect(request).toHaveBeenCalledWith('/helm/releases/list?all=true', {
    method: 'GET',
    headers: {},
  });
});

it('requests superseded revisions as a separate Helm state', async () => {
  await listSupersededReleases();
  expect(request).toHaveBeenCalledWith('/helm/releases/list?superseded=true', {
    method: 'GET',
    headers: {},
  });
});
