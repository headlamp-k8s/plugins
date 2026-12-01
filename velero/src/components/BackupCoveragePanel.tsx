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

import type Deployment from '@kinvolk/headlamp-plugin/lib/K8s/deployment';
import type Namespace from '@kinvolk/headlamp-plugin/lib/K8s/namespace';
import type PersistentVolumeClaim from '@kinvolk/headlamp-plugin/lib/K8s/persistentVolumeClaim';
import type StatefulSet from '@kinvolk/headlamp-plugin/lib/K8s/statefulSet';
import type { WorkloadTarget } from '../coverage';
import { useVeleroData } from '../hooks/useVeleroData';
import { useVeleroInstalled } from '../hooks/useVeleroInstalled';
import { BackupCoveragePanelPure } from './BackupCoveragePanelPure';

export { BackupCoveragePanelPure } from './BackupCoveragePanelPure';
export type { BackupCoveragePanelPureProps } from './BackupCoveragePanelPure';

function VeleroInstalledGate(props: { children: React.ReactElement }) {
  const { installed, loading: installLoading, error: installError } = useVeleroInstalled();

  if (installError) {
    return (
      <BackupCoveragePanelPure
        installed={null}
        loading={false}
        error={installError}
        coverage={[]}
      />
    );
  }

  if (installed !== true) {
    return <BackupCoveragePanelPure installed={installed} loading={installLoading} coverage={[]} />;
  }

  return props.children;
}

function workloadTarget(
  namespace: string,
  labels: Record<string, string> | undefined,
  resourceKind: WorkloadTarget['resourceKind']
): WorkloadTarget {
  return {
    namespace,
    labels: labels ?? {},
    resourceKind,
  };
}

function WorkloadBackupCoveragePanel(props: { target: WorkloadTarget }) {
  const { loading, error, getCoverageForWorkload } = useVeleroData();
  const coverage = getCoverageForWorkload(props.target);

  return (
    <BackupCoveragePanelPure
      installed
      loading={loading}
      error={error}
      coverage={coverage}
      emptyMessage="No Velero schedule covers this workload."
    />
  );
}

function NamespaceBackupCoveragePanel(props: { namespace: string }) {
  const { loading, error, getSchedulesForNamespace } = useVeleroData();
  const coverage = getSchedulesForNamespace(props.namespace);

  return (
    <BackupCoveragePanelPure
      installed
      loading={loading}
      error={error}
      coverage={coverage}
      emptyMessage="No Velero schedule targets this namespace."
      sectionTitle="Velero schedules targeting this namespace"
    />
  );
}

export function DeploymentBackupCoveragePanel(props: { resource: Deployment }) {
  const target = workloadTarget(
    props.resource.metadata.namespace,
    props.resource.metadata.labels,
    'deployments'
  );

  return (
    <VeleroInstalledGate>
      <WorkloadBackupCoveragePanel target={target} />
    </VeleroInstalledGate>
  );
}

export function StatefulSetBackupCoveragePanel(props: { resource: StatefulSet }) {
  const target = workloadTarget(
    props.resource.metadata.namespace,
    props.resource.metadata.labels,
    'statefulsets'
  );

  return (
    <VeleroInstalledGate>
      <WorkloadBackupCoveragePanel target={target} />
    </VeleroInstalledGate>
  );
}

export function PersistentVolumeClaimBackupCoveragePanel(props: {
  resource: PersistentVolumeClaim;
}) {
  const target = workloadTarget(
    props.resource.metadata.namespace,
    props.resource.metadata.labels,
    'persistentvolumeclaims'
  );

  return (
    <VeleroInstalledGate>
      <WorkloadBackupCoveragePanel target={target} />
    </VeleroInstalledGate>
  );
}

export function NamespaceVeleroBackupCoveragePanel(props: { resource: Namespace }) {
  return (
    <VeleroInstalledGate>
      <NamespaceBackupCoveragePanel namespace={props.resource.metadata.name} />
    </VeleroInstalledGate>
  );
}
