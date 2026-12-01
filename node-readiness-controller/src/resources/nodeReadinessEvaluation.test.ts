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
import { NodeReadinessEvaluation } from './nodeReadinessEvaluation';

vi.mock('@kinvolk/headlamp-plugin/lib/lib/k8s/crd', () => ({
  makeCustomResourceClass: vi.fn().mockImplementation(() => {
    return class MockCRD {
      jsonData: any;
      metadata: any;
      constructor(jsonData: any) {
        this.jsonData = jsonData;
        this.metadata = jsonData?.metadata;
      }
    };
  }),
}));

describe('NodeReadinessEvaluation resource class', () => {
  it('exposes correct detailsRoute and listRoute', () => {
    expect(NodeReadinessEvaluation.detailsRoute).toBe('nrc-evaluation-details');
    expect(NodeReadinessEvaluation.listRoute).toBe('Node Evaluations');
  });

  it('correctly reads nodeName from spec.nodeName or metadata.name', () => {
    const evalWithSpec = new NodeReadinessEvaluation({
      metadata: { name: 'worker-01' },
      spec: { nodeName: 'custom-node-01' },
    });
    expect(evalWithSpec.nodeName).toBe('custom-node-01');

    const evalWithMetaOnly = new NodeReadinessEvaluation({
      metadata: { name: 'worker-02' },
      spec: { nodeName: '' },
    });
    expect(evalWithMetaOnly.nodeName).toBe('worker-02');
  });

  it('exposes status, state, and rules getters with safe defaults', () => {
    const rawData = {
      metadata: { name: 'worker-01' },
      spec: { nodeName: 'worker-01' },
      status: {
        state: 'Available' as const,
        rules: [
          {
            ruleName: '01-healthy-rule',
            ruleStatus: 'Satisfied' as const,
            taintStatus: 'Absent' as const,
          },
        ],
      },
    };

    const evalInstance = new NodeReadinessEvaluation(rawData);
    expect(evalInstance.spec).toEqual(rawData.spec);
    expect(evalInstance.status).toEqual(rawData.status);
    expect(evalInstance.state).toBe('Available');
    expect(evalInstance.rules).toHaveLength(1);
    expect(evalInstance.rules[0].ruleName).toBe('01-healthy-rule');
  });

  it('handles empty status gracefully', () => {
    const emptyEval = new NodeReadinessEvaluation({
      metadata: { name: 'worker-empty' },
      spec: { nodeName: 'worker-empty' },
    });

    expect(emptyEval.status).toBeUndefined();
    expect(emptyEval.state).toBeUndefined();
    expect(emptyEval.rules).toEqual([]);
  });
});
