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

/**
 * Shows the children only when Velero is installed in `cluster`, the cluster of the
 * resource whose details page this panel is on (not just the first cluster in the URL).
 */
function VeleroInstalledGate(props: { cluster?: string; children: React.ReactElement }) {
  const {
    installed,
    loading: installLoading,
    error: installError,
  } = useVeleroInstalled(props.cluster);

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
  resource: Deployment | StatefulSet | PersistentVolumeClaim,
  resourceKind: WorkloadTarget['resourceKind']
): WorkloadTarget {
  return {
    cluster: resource.cluster,
    namespace: resource.metadata.namespace,
    labels: resource.metadata.labels ?? {},
    resourceKind,
  };
}

function WorkloadBackupCoveragePanel(props: { target: WorkloadTarget }) {
  // Only the workload's cluster: a Schedule elsewhere doesn't back this workload up.
  const { loading, error, getCoverageForWorkload } = useVeleroData(undefined, props.target.cluster);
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

function NamespaceBackupCoveragePanel(props: { namespace: string; cluster?: string }) {
  const { loading, error, getSchedulesForNamespace } = useVeleroData(undefined, props.cluster);
  const coverage = getSchedulesForNamespace(props.namespace, props.cluster);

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
  const target = workloadTarget(props.resource, 'deployments');

  return (
    <VeleroInstalledGate cluster={target.cluster}>
      <WorkloadBackupCoveragePanel target={target} />
    </VeleroInstalledGate>
  );
}

export function StatefulSetBackupCoveragePanel(props: { resource: StatefulSet }) {
  const target = workloadTarget(props.resource, 'statefulsets');

  return (
    <VeleroInstalledGate cluster={target.cluster}>
      <WorkloadBackupCoveragePanel target={target} />
    </VeleroInstalledGate>
  );
}

export function PersistentVolumeClaimBackupCoveragePanel(props: {
  resource: PersistentVolumeClaim;
}) {
  const target = workloadTarget(props.resource, 'persistentvolumeclaims');

  return (
    <VeleroInstalledGate cluster={target.cluster}>
      <WorkloadBackupCoveragePanel target={target} />
    </VeleroInstalledGate>
  );
}

export function NamespaceVeleroBackupCoveragePanel(props: { resource: Namespace }) {
  const cluster = props.resource.cluster;

  return (
    <VeleroInstalledGate cluster={cluster}>
      <NamespaceBackupCoveragePanel namespace={props.resource.metadata.name} cluster={cluster} />
    </VeleroInstalledGate>
  );
}
