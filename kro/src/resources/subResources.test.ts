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

  it('reports Job outcomes from the Complete and Failed conditions', () => {
    const job = (status: object, conditions: object[] = []) => ({
      status: { ...status, conditions },
    });

    expect(
      getSubResourceHealth('Job', job({ succeeded: 1 }, [{ type: 'Complete', status: 'True' }]))
    ).toEqual({ status: 'success', label: 'Succeeded' });
    expect(
      getSubResourceHealth('Job', job({ failed: 2 }, [{ type: 'Failed', status: 'True' }]))
    ).toEqual({ status: 'error', label: 'Failed (2)' });
    expect(getSubResourceHealth('Job', job({ active: 1 }))).toEqual({
      status: 'warning',
      label: 'Running',
    });
    expect(getSubResourceHealth('Job', job({}))).toEqual({ status: 'warning', label: 'Pending' });
  });

  it('does not report a Job as failed while it retries failed pods', () => {
    expect(getSubResourceHealth('Job', { status: { failed: 1, active: 1 } })).toEqual({
      status: 'warning',
      label: 'Running (1 failed)',
    });
    expect(getSubResourceHealth('Job', { status: { failed: 2 } })).toEqual({
      status: 'warning',
      label: 'Retrying (2 failed)',
    });
  });

  it('does not report a Job as succeeded before all completions succeed', () => {
    expect(
      getSubResourceHealth('Job', { spec: { completions: 3 }, status: { succeeded: 1, active: 1 } })
    ).toEqual({ status: 'warning', label: 'Running' });
  });

  it('reports a Job that failed after some pods succeeded as failed', () => {
    expect(
      getSubResourceHealth('Job', {
        status: { succeeded: 1, failed: 4, conditions: [{ type: 'Failed', status: 'True' }] },
      })
    ).toEqual({ status: 'error', label: 'Failed (4)' });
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
