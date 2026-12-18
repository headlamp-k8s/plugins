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
import {
  getBootstrapKind,
  getClusterKey,
  getClusterKeyForResource,
  getClusterOptionLabel,
  isLabelledForCluster,
} from './capiUtils';
import { getPriorityErrorForCluster } from './clusterHealth';

function cluster(namespace: string, uid: string) {
  return { kind: 'Cluster', metadata: { name: 'prod', namespace, uid } };
}

function machine(namespace: string, phase: string, ready: 'True' | 'False') {
  return {
    kind: 'Machine',
    metadata: {
      name: `prod-${namespace}-m1`,
      namespace,
      labels: { 'cluster.x-k8s.io/cluster-name': 'prod' },
    },
    status: {
      phase,
      conditions: [
        {
          type: 'Ready',
          status: ready,
          reason: 'InfrastructureProvisioningFailed',
          message: 'instance quota exceeded',
        },
      ],
    },
  };
}

describe('clusters with the same name in different namespaces', () => {
  const alpha = cluster('alpha', 'uid-a');
  const beta = cluster('beta', 'uid-b');
  const machines = [machine('alpha', 'Running', 'True'), machine('beta', 'Failed', 'False')];

  it('keys clusters and their resources by namespace', () => {
    expect(getClusterKey(alpha)).toBe('alpha/prod');
    expect(getClusterKeyForResource(machines[1])).toBe('beta/prod');
  });

  it('only matches labelled resources in the cluster namespace', () => {
    expect(isLabelledForCluster(machines[0], alpha)).toBe(true);
    expect(isLabelledForCluster(machines[1], alpha)).toBe(false);
  });

  it('does not report the other cluster machine as an error', () => {
    const resources = [{ className: 'Machine', items: machines }];
    expect(getPriorityErrorForCluster(alpha, resources)).toBeNull();
    expect(getPriorityErrorForCluster(beta, resources)?.resource).toBe(machines[1]);
  });

  it('takes the bootstrap kind from a MachineDeployment in the cluster namespace', () => {
    const md = (namespace: string, kind: string) => ({
      metadata: { namespace, labels: { 'cluster.x-k8s.io/cluster-name': 'prod' } },
      spec: { template: { spec: { bootstrap: { configRef: { kind } } } } },
    });
    const mds = [md('beta', 'TalosConfigTemplate'), md('alpha', 'KubeadmConfigTemplate')];
    expect(getBootstrapKind(alpha, mds, [])).toBe('Kubeadm');
  });

  it('adds the namespace to the picker label only when names repeat', () => {
    const other = { metadata: { name: 'dev', namespace: 'default', uid: 'uid-c' } };
    expect(getClusterOptionLabel(alpha, [alpha, beta, other])).toBe('prod (alpha)');
    expect(getClusterOptionLabel(other, [alpha, beta, other])).toBe('dev');
  });
});
