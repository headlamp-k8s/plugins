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

import { MetadataDictGrid } from '@kinvolk/headlamp-plugin/lib/components/common';
import { KubeadmControlPlane } from '../../resources/kubeadmcontrolplane';
import { MachineDeployment } from '../../resources/machinedeployment';
import { MachinePool } from '../../resources/machinepool';
import { MachineSet } from '../../resources/machineset';

export type ReplicaOwner = KubeadmControlPlane | MachineDeployment | MachineSet | MachinePool;
type ReplicaLike = {
  spec?: { replicas?: number };
  status?: {
    replicas?: number;
    readyReplicas?: number;
    availableReplicas?: number;
    updatedReplicas?: number;
  };
  upToDateReplicas?: number;
};
export interface RollingUpdateStrategy {
  maxUnavailable?: number | string;
  maxSurge?: number | string;
}

export interface UpdateStrategy {
  type?: string;
  rollingUpdate?: RollingUpdateStrategy;
}

export type RenderUpdateStrategy = (MachineDeployment | KubeadmControlPlane) & {
  spec?: {
    strategy?: UpdateStrategy;
    rollout?: { strategy?: UpdateStrategy };
    rolloutStrategy?: UpdateStrategy;
  };
};

/**
 * Determines whether to show the update strategy for a resource.
 *
 * @param item - The MachineDeployment or KubeadmControlPlane resource.
 * @returns True if a rollout or update strategy is defined.
 * @see https://cluster-api.sigs.k8s.io/developer/architecture/controllers/machine-deployment.html#update-strategy
 */
export function showUpdateStrategy(item: RenderUpdateStrategy): boolean {
  const v1beta1Strategy = item.spec?.strategy;
  const v1beta2Strategy = item.spec?.rollout?.strategy ?? item.spec?.rolloutStrategy;
  return !!(v1beta1Strategy || v1beta2Strategy);
}

/**
 * Renders the update strategy details (e.g., RollingUpdate with maxSurge/maxUnavailable).
 *
 * @param item - The MachineDeployment or KubeadmControlPlane resource.
 * @returns A formatted string describing the update strategy.
 */
export function renderUpdateStrategy(item: RenderUpdateStrategy) {
  const strategy =
    item.spec?.strategy ?? item.spec?.rollout?.strategy ?? item.spec?.rolloutStrategy;

  if (!strategy?.type) return '-';

  if (strategy.type === 'RollingUpdate') {
    const r = strategy.rollingUpdate || {};

    const parts: string[] = [];

    if ('maxUnavailable' in r && r.maxUnavailable !== undefined) {
      parts.push(`maxUnavailable=${r.maxUnavailable}`);
    }

    if ('maxSurge' in r && r.maxSurge !== undefined) {
      parts.push(`maxSurge=${r.maxSurge}`);
    }

    return parts.length ? `RollingUpdate (${parts.join(', ')})` : 'RollingUpdate';
  }

  return strategy.type;
}

/**
 * Determines whether to show replica counts for a resource.
 *
 * @param item - The resource (MachineSet, MachinePool, etc.) or a replica-like object.
 * @returns True if replicas are defined in spec or status.
 */
export function showReplicas(item: ReplicaOwner | ReplicaLike): boolean {
  return item.spec?.replicas !== undefined || item.status?.replicas !== undefined;
}

/**
 * Renders a grid of replica counts (Desired, Ready, Up-to-date, Available, Total).
 *
 * @param item - The resource or a replica-like object.
 * @returns A MetadataDictGrid component showing the replica counts.
 * @see https://cluster-api.sigs.k8s.io/reference/glossary.html#replicaset
 */
export function renderReplicas(item: ReplicaOwner | ReplicaLike, t: (key: string) => string) {
  if (!showReplicas(item)) return null;

  const status = item.status;
  const desired = item.spec?.replicas !== undefined ? String(item.spec.replicas) : '—';
  const total = status?.replicas ?? 0;
  const ready = status?.readyReplicas ?? 0;
  const available =
    status && 'availableReplicas' in status
      ? (status as { availableReplicas?: number }).availableReplicas
      : undefined;

  let upToDate: number | undefined;
  if ('upToDateReplicas' in item) {
    upToDate = (item as MachineSet).upToDateReplicas;
  } else if (status && 'updatedReplicas' in status) {
    upToDate = (status as { updatedReplicas?: number }).updatedReplicas;
  }

  const values: Record<string, string> = {
    [t('Desired')]: desired,
    [t('Ready')]: String(ready),
  };

  if (upToDate !== undefined) {
    values[t('Up-to-date')] = String(upToDate);
  }
  if (available !== undefined) {
    values[t('Available')] = String(available);
  }

  values[t('Total')] = String(total);

  return (
    <MetadataDictGrid
      dict={values}
      gridProps={{
        direction: 'column',
        justifyContent: 'flex-start',
        alignItems: 'flex-start',
      }}
    />
  );
}
