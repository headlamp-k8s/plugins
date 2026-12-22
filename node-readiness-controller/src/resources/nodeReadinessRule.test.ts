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

import { describe, expect, it, vi } from 'vitest';
import { nrcRouteNames } from '../utils/routes';
import { NodeReadinessRule } from './nodeReadinessRule';

vi.mock('@kinvolk/headlamp-plugin/lib/lib/k8s/crd', () => ({
  makeCustomResourceClass: vi.fn().mockImplementation(() => {
    return class MockCRD {
      static get listRoute(): string {
        return 'nodereadinessrules';
      }
      jsonData: any;
      constructor(jsonData: any) {
        this.jsonData = jsonData;
      }
    };
  }),
}));

describe('NodeReadinessRule resource class', () => {
  it('exposes the plugin rule routes so the details Back button returns to the rules list', () => {
    expect(NodeReadinessRule.detailsRoute).toBe(nrcRouteNames.ruleDetail);
    expect(NodeReadinessRule.listRoute).toBe(nrcRouteNames.rulesList);
  });
});
