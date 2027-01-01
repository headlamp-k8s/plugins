import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeploymentBackupCoveragePanel,
  NamespaceVeleroBackupCoveragePanel,
  PersistentVolumeClaimBackupCoveragePanel,
  StatefulSetBackupCoveragePanel,
} from './BackupCoveragePanel';

const calls = vi.hoisted(() => ({
  installed: [] as (string | undefined)[],
  data: [] as [string | undefined, string | undefined][],
  workloadTargets: [] as unknown[],
  namespaceQueries: [] as [string, string | undefined][],
}));

vi.mock('../hooks/useVeleroInstalled', () => ({
  useVeleroInstalled: (cluster?: string) => {
    calls.installed.push(cluster);
    return { installed: true, loading: false, error: null };
  },
}));

vi.mock('../hooks/useVeleroData', () => ({
  useVeleroData: (namespace?: string, cluster?: string) => {
    calls.data.push([namespace, cluster]);
    return {
      loading: false,
      error: null,
      getCoverageForWorkload: (target: unknown) => {
        calls.workloadTargets.push(target);
        return [];
      },
      getSchedulesForNamespace: (namespace: string, cluster?: string) => {
        calls.namespaceQueries.push([namespace, cluster]);
        return [];
      },
    };
  },
}));

vi.mock('./BackupCoveragePanelPure', () => ({ BackupCoveragePanelPure: () => null }));

/** A workload as a details page hands it to the section: from the second selected cluster. */
function resource(name: string, namespace?: string) {
  return {
    cluster: 'dev',
    metadata: { name, namespace, labels: { app: name } },
  } as any;
}

describe('Backup coverage panels', () => {
  beforeEach(() => {
    calls.installed.length = 0;
    calls.data.length = 0;
    calls.workloadTargets.length = 0;
    calls.namespaceQueries.length = 0;
  });

  /** The workload panels, typed loosely so one test can render each with a stand-in resource. */
  type WorkloadPanel = (props: { resource: any }) => React.ReactElement;

  it.each<[string, WorkloadPanel, string]>([
    ['Deployment', DeploymentBackupCoveragePanel, 'deployments'],
    ['StatefulSet', StatefulSetBackupCoveragePanel, 'statefulsets'],
    ['PersistentVolumeClaim', PersistentVolumeClaimBackupCoveragePanel, 'persistentvolumeclaims'],
  ])('%s: checks and counts coverage in the workload cluster only', (_, Panel, resourceKind) => {
    render(<Panel resource={resource('web', 'shop')} />);

    expect(calls.installed).toEqual(['dev']);
    expect(calls.data).toEqual([[undefined, 'dev']]);
    expect(calls.workloadTargets).toEqual([
      { cluster: 'dev', namespace: 'shop', labels: { app: 'web' }, resourceKind },
    ]);
  });

  it('Namespace: checks and lists schedules in the namespace cluster only', () => {
    render(<NamespaceVeleroBackupCoveragePanel resource={resource('shop')} />);

    expect(calls.installed).toEqual(['dev']);
    expect(calls.data).toEqual([[undefined, 'dev']]);
    expect(calls.namespaceQueries).toEqual([['shop', 'dev']]);
  });
});
