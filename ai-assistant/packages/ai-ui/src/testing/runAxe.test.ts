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

import { afterEach, describe, expect, it } from 'vitest';
import { runAxe } from './runAxe';

describe('runAxe', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('returns no violations for accessible controls', async () => {
    document.body.innerHTML = '<main><button type="button">Save</button></main>';

    await expect(runAxe()).resolves.toEqual([]);
  });

  it('reports accessibility violations within the requested container', async () => {
    const container = document.createElement('main');
    container.innerHTML = '<img src="cluster.svg">';
    document.body.append(container);

    const violations = await runAxe(container);

    expect(violations.map(violation => violation.id)).toContain('image-alt');
  });
});
