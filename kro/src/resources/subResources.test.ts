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
import { getNodeId, getResolvedValues, getSubResourceHealth } from './subResources';

describe('getSubResourceHealth', () => {
  it('reports Deployment readiness against desired replicas', () => {
    expect(
      getSubResourceHealth('Deployment', { spec: { replicas: 2 }, status: { readyReplicas: 2 } })
    ).toEqual({ status: 'success', label: '2/2 ready' });
    expect(
      getSubResourceHealth('Deployment', { spec: { replicas: 2 }, status: { readyReplicas: 1 } })
    ).toEqual({ status: 'error', label: '1/2 ready' });
    // Scaled to zero (e.g. an unapproved kro gate) is not healthy.
    expect(getSubResourceHealth('Deployment', { spec: { replicas: 0 }, status: {} })).toEqual({
      status: 'error',
      label: '0/0 ready',
    });
  });

  it('defaults omitted replicas to 1 (Kubernetes API default)', () => {
    // When spec.replicas is omitted, Kubernetes defaults to 1.
    // A single ready pod should be success, not error.
    expect(
      getSubResourceHealth('Deployment', { spec: {}, status: { readyReplicas: 1 } })
    ).toEqual({ status: 'success', label: '1/1 ready' });
    expect(
      getSubResourceHealth('StatefulSet', { spec: {}, status: { readyReplicas: 1 } })
    ).toEqual({ status: 'success', label: '1/1 ready' });
    // Pod not yet ready with omitted replicas should be error.
    expect(
      getSubResourceHealth('Deployment', { spec: {}, status: { readyReplicas: 0 } })
    ).toEqual({ status: 'error', label: '0/1 ready' });
    // No status at all with omitted replicas.
    expect(
      getSubResourceHealth('Deployment', { spec: {}, status: {} })
    ).toEqual({ status: 'error', label: '0/1 ready' });
  });

  it('maps PVC phases', () => {
    expect(getSubResourceHealth('PersistentVolumeClaim', { status: { phase: 'Bound' } })).toEqual({
      status: 'success',
      label: 'Bound',
    });
    expect(
      getSubResourceHealth('PersistentVolumeClaim', { status: { phase: 'Pending' } }).status
    ).toBe('warning');
    expect(
      getSubResourceHealth('PersistentVolumeClaim', { status: { phase: 'Lost' } }).status
    ).toBe('error');
  });

  it('reports Job outcomes', () => {
    expect(getSubResourceHealth('Job', { status: { succeeded: 1 } }).status).toBe('success');
    expect(getSubResourceHealth('Job', { status: { failed: 2 } }).label).toBe('Failed (2)');
    expect(getSubResourceHealth('Job', { status: { active: 1 } }).label).toBe('Running');
  });

  it('maps each state of a Ready condition separately', () => {
    const withReady = (status?: string) => ({
      status: { conditions: [{ type: 'Ready', ...(status === undefined ? {} : { status }) }] },
    });

    expect(getSubResourceHealth('Widget', withReady('True'))).toEqual({
      status: 'success',
      label: 'Ready',
    });
    expect(getSubResourceHealth('Widget', withReady('False'))).toEqual({
      status: 'error',
      label: 'Not Ready',
    });
    // Unknown means still reconciling, not failed.
    expect(getSubResourceHealth('Widget', withReady('Unknown'))).toEqual({
      status: 'warning',
      label: 'Reconciling',
    });
    // A Ready condition with no status yet is treated the same way.
    expect(getSubResourceHealth('Widget', withReady())).toEqual({
      status: 'warning',
      label: 'Reconciling',
    });
  });

  it('finds the Ready condition among other conditions', () => {
    expect(
      getSubResourceHealth('Widget', {
        status: {
          conditions: [
            { type: 'Synced', status: 'True' },
            { type: 'Ready', status: 'Unknown' },
          ],
        },
      })
    ).toEqual({ status: 'warning', label: 'Reconciling' });
  });

  it('uses a Ready condition when present, else "Created", and never throws on junk', () => {
    expect(
      getSubResourceHealth('Widget', {
        status: { conditions: [{ type: 'Ready', status: 'True' }] },
      })
    ).toEqual({ status: 'success', label: 'Ready' });
    expect(getSubResourceHealth('ConfigMap', {})).toEqual({ status: 'success', label: 'Created' });
    expect(getSubResourceHealth('Widget', null).label).toBe('Created');
    expect(getSubResourceHealth('Widget', { status: { conditions: 'junk' } }).label).toBe(
      'Created'
    );
  });
});

describe('getResolvedValues', () => {
  it('surfaces the PVC storageClass — the demo portability proof — and capacity', () => {
    expect(
      getResolvedValues('PersistentVolumeClaim', {
        spec: { storageClassName: 'gp3' },
        status: { capacity: { storage: '8Gi' } },
      })
    ).toBe('storageClass: gp3, capacity: 8Gi');
    expect(getResolvedValues('PersistentVolumeClaim', { spec: {} })).toBe(
      'storageClass: (cluster default)'
    );
  });

  it('surfaces Deployment replicas and Service type/clusterIP', () => {
    expect(
      getResolvedValues('Deployment', { spec: { replicas: 2 }, status: { readyReplicas: 2 } })
    ).toBe('replicas: 2/2');
    expect(
      getResolvedValues('Service', { spec: { type: 'ClusterIP', clusterIP: '10.0.0.1' } })
    ).toBe('type: ClusterIP, clusterIP: 10.0.0.1');
    expect(getResolvedValues('Service', { spec: { clusterIP: 'None' } })).toBe('type: ClusterIP');
  });

  it('defaults omitted replicas to 1 in resolved values', () => {
    // When spec.replicas is omitted, should show /1 not /0.
    expect(
      getResolvedValues('Deployment', { spec: {}, status: { readyReplicas: 1 } })
    ).toBe('replicas: 1/1');
    expect(
      getResolvedValues('StatefulSet', { spec: {}, status: { readyReplicas: 1 } })
    ).toBe('replicas: 1/1');
    expect(
      getResolvedValues('Deployment', { spec: {}, status: {} })
    ).toBe('replicas: 0/1');
  });

  it('returns empty for kinds without resolved values', () => {
    expect(getResolvedValues('ServiceAccount', {})).toBe('');
  });
});

describe('getNodeId', () => {
  it('reads the kro.run/node-id label with a fallback', () => {
    expect(getNodeId({ metadata: { labels: { 'kro.run/node-id': 'cache' } } })).toBe('cache');
    expect(getNodeId({ metadata: {} })).toBe('-');
    expect(getNodeId(null)).toBe('-');
  });
});
