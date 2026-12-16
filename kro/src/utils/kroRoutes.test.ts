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
import { kroRouteNames, kroRoutePaths } from './kroRoutes';

describe('kroRoutes', () => {
  it('defines a detail path parameterized by name only (RGDs are cluster-scoped)', () => {
    expect(kroRoutePaths.resourceGraphDefinitionDetail).toBe('/kro/resourcegraphdefinitions/:name');
    expect(kroRoutePaths.resourceGraphDefinitionDetail).not.toContain(':namespace');
  });

  it('has a route name for every route path', () => {
    expect(Object.keys(kroRouteNames).sort()).toEqual(Object.keys(kroRoutePaths).sort());
  });
});
