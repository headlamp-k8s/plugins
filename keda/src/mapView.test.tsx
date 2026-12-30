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

import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findAuthenticationEdges,
  findScaledJobEdges,
  findScaledObjectEdges,
  kedaSource,
} from './mapView';

const mockLists = vi.hoisted(() => ({
  scaledObjects: [] as any[],
  scaledJobs: [] as any[],
  triggerAuthentications: [] as any[],
  clusterTriggerAuthentications: [] as any[],
  hpas: [] as any[],
  jobs: [] as any[],
}));

vi.mock('@iconify/react', () => ({
  Icon: () => null,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      HorizontalPodAutoscaler: {
        useList: () => [mockLists.hpas],
      },
      Job: {
        useList: () => [mockLists.jobs],
      },
    },
  },
}));

vi.mock('./resources/scaledobject', () => ({
  ScaledObject: {
    apiVersion: 'keda.sh/v1alpha1',
    kind: 'ScaledObject',
    useList: () => [mockLists.scaledObjects],
  },
}));

vi.mock('./resources/scaledjob', () => ({
  ScaledJob: {
    apiVersion: 'keda.sh/v1alpha1',
    kind: 'ScaledJob',
    useList: () => [mockLists.scaledJobs],
  },
}));

vi.mock('./resources/triggerAuthentication', () => ({
  TriggerAuthentication: {
    kind: 'TriggerAuthentication',
    useList: () => [mockLists.triggerAuthentications],
  },
}));

vi.mock('./resources/clusterTriggerAuthentication', () => ({
  ClusterTriggerAuthentication: {
    kind: 'ClusterTriggerAuthentication',
    useList: () => [mockLists.clusterTriggerAuthentications],
  },
}));

vi.mock('./components/scaledobjects/Detail', () => ({
  ScaledObjectDetail: ({
    name,
    namespace,
    cluster,
  }: {
    name?: string;
    namespace?: string;
    cluster?: string;
  }) => <div data-testid="so-detail">{`${cluster}/${namespace}/${name}`}</div>,
}));

vi.mock('./components/scaledjobs/Detail', () => ({
  ScaledJobDetail: ({
    name,
    namespace,
    cluster,
  }: {
    name?: string;
    namespace?: string;
    cluster?: string;
  }) => <div data-testid="sj-detail">{`${cluster}/${namespace}/${name}`}</div>,
}));

vi.mock('./components/triggerauthentication/Detail', () => ({
  TriggerAuthenticationDetail: ({
    name,
    namespace,
    cluster,
  }: {
    name?: string;
    namespace?: string;
    cluster?: string;
  }) => <div data-testid="ta-detail">{`${cluster}/${namespace}/${name}`}</div>,
}));

vi.mock('./components/clustertriggerauthentication/Detail', () => ({
  ClusterTriggerAuthenticationDetail: ({ name, cluster }: { name?: string; cluster?: string }) => (
    <div data-testid="cta-detail">{`${cluster}/${name}`}</div>
  ),
}));

function makeScaledObject(uid: string, name: string, cluster: string, authRef?: any) {
  return {
    cluster,
    metadata: { uid, name, namespace: 'default' },
    jsonData: { metadata: { uid, name, namespace: 'default' } },
    spec: {
      scaleTargetRef: { name: 'demo-app' },
      triggers: authRef ? [{ type: 'prometheus', authenticationRef: authRef }] : [],
    },
  } as any;
}

function makeScaledJob(uid: string, name: string, cluster: string, authRef?: any) {
  return {
    cluster,
    metadata: { uid, name, namespace: 'default' },
    jsonData: { metadata: { uid, name, namespace: 'default' } },
    spec: {
      jobTargetRef: { template: { spec: { containers: [] } } },
      triggers: authRef ? [{ type: 'prometheus', authenticationRef: authRef }] : [],
    },
  } as any;
}

function makeAuth(uid: string, name: string, cluster: string, namespace?: string) {
  return {
    cluster,
    metadata: { uid, name, ...(namespace ? { namespace } : {}) },
    jsonData: { metadata: { uid, name, ...(namespace ? { namespace } : {}) } },
  } as any;
}

describe('keda mapView multi-cluster isolation', () => {
  beforeEach(() => {
    mockLists.scaledObjects = [];
    mockLists.scaledJobs = [];
    mockLists.triggerAuthentications = [];
    mockLists.clusterTriggerAuthentications = [];
    mockLists.hpas = [];
    mockLists.jobs = [];
  });

  it('links TriggerAuthentication edges only within the same cluster', () => {
    const soA = makeScaledObject('so-a', 'scaler-a', 'cluster-a', { name: 'shared-auth' });
    const soB = makeScaledObject('so-b', 'scaler-b', 'cluster-b', { name: 'shared-auth' });
    const authA = makeAuth('auth-a', 'shared-auth', 'cluster-a', 'default');
    const authB = makeAuth('auth-b', 'shared-auth', 'cluster-b', 'default');

    expect(findAuthenticationEdges(soA, [authB, authA], [])).toEqual([
      { id: 'so-a-auth-a', source: 'so-a', target: 'auth-a' },
    ]);
    expect(findAuthenticationEdges(soB, [authA, authB], [])).toEqual([
      { id: 'so-b-auth-b', source: 'so-b', target: 'auth-b' },
    ]);
  });

  it('links ClusterTriggerAuthentication edges only within the same cluster and skips mismatched clusters', () => {
    const soA = makeScaledObject('so-a', 'scaler-a', 'cluster-a', {
      name: 'global-auth',
      kind: 'ClusterTriggerAuthentication',
    });
    const ctaA = makeAuth('cta-a', 'global-auth', 'cluster-a');
    const ctaB = makeAuth('cta-b', 'global-auth', 'cluster-b');

    expect(findAuthenticationEdges(soA, [], [ctaB, ctaA])).toEqual([
      { id: 'so-a-cta-a', source: 'so-a', target: 'cta-a' },
    ]);
    expect(findAuthenticationEdges(soA, [], [ctaB])).toEqual([]);
  });

  it('links ScaledObject to its HPA only within the same cluster', () => {
    const soB = makeScaledObject('so-b', 'same-scaler', 'cluster-b');
    const hpaA = {
      cluster: 'cluster-a',
      metadata: {
        uid: 'hpa-a',
        namespace: 'default',
        ownerReferences: [
          { apiVersion: 'keda.sh/v1alpha1', kind: 'ScaledObject', name: 'same-scaler' },
        ],
      },
    };
    const hpaB = {
      cluster: 'cluster-b',
      metadata: {
        uid: 'hpa-b',
        namespace: 'default',
        ownerReferences: [
          { apiVersion: 'keda.sh/v1alpha1', kind: 'ScaledObject', name: 'same-scaler' },
        ],
      },
    };

    expect(findScaledObjectEdges([soB], [], [], [hpaA, hpaB])).toEqual([
      { id: 'so-b-hpa-b', source: 'so-b', target: 'hpa-b' },
    ]);
  });

  it('links ScaledJob to its owned Jobs only within the same cluster', () => {
    const sjB = makeScaledJob('sj-b', 'batch-scaler', 'cluster-b');
    const jobA = {
      cluster: 'cluster-a',
      metadata: {
        uid: 'job-a',
        namespace: 'default',
        ownerReferences: [{ kind: 'ScaledJob', name: 'batch-scaler' }],
      },
    };
    const jobB = {
      cluster: 'cluster-b',
      metadata: {
        uid: 'job-b',
        namespace: 'default',
        ownerReferences: [{ kind: 'ScaledJob', name: 'batch-scaler' }],
      },
    };

    expect(findScaledJobEdges([sjB], [], [], [jobA, jobB])).toEqual([
      { id: 'sj-b-job-b', source: 'sj-b', target: 'job-b' },
    ]);
  });

  it('passes node.kubeObject.cluster to every map node detailsComponent', () => {
    mockLists.scaledObjects = [makeScaledObject('so-b', 'scaler-b', 'cluster-b')];
    mockLists.scaledJobs = [makeScaledJob('sj-b', 'job-b', 'cluster-b')];
    mockLists.triggerAuthentications = [makeAuth('ta-b', 'auth-b', 'cluster-b', 'default')];
    mockLists.clusterTriggerAuthentications = [makeAuth('cta-b', 'cauth-b', 'cluster-b')];

    function SourceTester({ sourceIndex }: { sourceIndex: number }) {
      const data = kedaSource.sources[sourceIndex].useData();
      const node = data.nodes[0];
      const Details = node.detailsComponent;
      return <Details node={node} />;
    }

    render(
      <>
        <SourceTester sourceIndex={0} />
        <SourceTester sourceIndex={1} />
        <SourceTester sourceIndex={2} />
        <SourceTester sourceIndex={3} />
      </>
    );

    expect(screen.getByTestId('so-detail')).toHaveTextContent('cluster-b/default/scaler-b');
    expect(screen.getByTestId('sj-detail')).toHaveTextContent('cluster-b/default/job-b');
    expect(screen.getByTestId('ta-detail')).toHaveTextContent('cluster-b/default/auth-b');
    expect(screen.getByTestId('cta-detail')).toHaveTextContent('cluster-b/cauth-b');
  });
});
