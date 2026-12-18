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
import { isResourceReadyByKind } from './capiUtils';

function replicated(replicas: number | undefined, readyReplicas: number | undefined) {
  return { spec: { replicas }, status: { readyReplicas } };
}

describe('isResourceReadyByKind', () => {
  for (const kind of ['MachineDeployment', 'MachineSet', 'MachinePool']) {
    describe(kind, () => {
      it('is ready when all desired replicas are ready', () => {
        expect(isResourceReadyByKind(replicated(3, 3), kind)).toBe(true);
      });

      it('is not ready while some desired replicas are not ready', () => {
        expect(isResourceReadyByKind(replicated(3, 2), kind)).toBe(false);
        expect(isResourceReadyByKind(replicated(1, undefined), kind)).toBe(false);
      });

      it('is ready when scaled to zero replicas', () => {
        expect(isResourceReadyByKind(replicated(0, 0), kind)).toBe(true);
        expect(isResourceReadyByKind(replicated(0, undefined), kind)).toBe(true);
      });

      it('is not ready while scaling down to zero', () => {
        expect(isResourceReadyByKind(replicated(0, 1), kind)).toBe(false);
      });
    });
  }
});
