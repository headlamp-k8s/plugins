import { render } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsedClustersSection } from './clusterclasses/UsedClustersSection';
import { OwnedMachinesSection } from './common/Resource';

/** What the sections asked for and what they rendered. */
const seen = vi.hoisted(() => ({
  machineListOpts: [] as unknown[],
  clusterListOpts: [] as unknown[],
  machinesShown: [] as string[][],
  clustersShown: [] as string[][],
  clusters: [] as unknown[],
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => {
  const Stub = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    EmptyContent: Stub,
    Link: Stub,
    Loader: () => null,
    MetadataDictGrid: () => null,
    NameValueTable: () => null,
    SectionBox: Stub,
    StatusLabel: Stub,
    // Record the Clusters the "Clusters" section lists.
    SimpleTable: ({ data }: { data: { metadata: { namespace: string; name: string } }[] }) => {
      seen.clustersShown.push(data.map(c => `${c.metadata.namespace}/${c.metadata.name}`));
      return null;
    },
  };
});

vi.mock('../utils/capiVersion', () => ({ useCapiApiVersion: () => 'v1beta2' }));
vi.mock('../resources/cluster', () => ({
  Cluster: {
    useList: (opts: unknown) => {
      seen.clusterListOpts.push(opts);
      return [seen.clusters, null];
    },
  },
}));
vi.mock('./common/util', () => ({
  getPhaseStatus: () => '',
  renderReference: () => null,
  rowsToDict: () => ({}),
  toNameValueRows: () => [],
}));

// The Machines section: every Machine is labelled as owned by `workload-md-0`.
vi.mock('../resources/machine', () => ({
  Machine: {
    crdName: 'machines.cluster.x-k8s.io',
    withApiVersion: () => ({
      useList: (opts: unknown) => {
        seen.machineListOpts.push(opts);
        return [
          [
            {
              metadata: {
                name: 'workload-md-0-abc',
                labels: { 'cluster.x-k8s.io/deployment-name': 'workload-md-0' },
              },
            },
          ],
          null,
        ];
      },
    }),
  },
}));
vi.mock('../resources/common', () => ({ formatDeletionTimeout: () => '' }));
vi.mock('../resources/kubeadmconfig', () => ({}));
vi.mock('../resources/kubeadmcontrolplane', () => ({}));
vi.mock('../resources/machinedeployment', () => ({}));
vi.mock('../resources/machinepool', () => ({}));
vi.mock('../resources/machineset', () => ({}));
vi.mock('./machines/List', () => ({
  MachineListRenderer: ({ machines }: { machines: { metadata: { name: string } }[] | null }) => {
    seen.machinesShown.push((machines ?? []).map(m => m.metadata.name));
    return null;
  },
}));

/** A Cluster as a list returns it: `namespace/name`, using `classRef`. */
function capiCluster(
  namespace: string,
  name: string,
  classRef: { name: string; namespace?: string }
) {
  const jsonData = { metadata: { name, namespace }, spec: { topology: { classRef } } };
  return { ...jsonData, jsonData, cluster: 'capi-b' };
}

describe('Cluster API details sections', () => {
  beforeEach(() => {
    seen.machineListOpts.length = 0;
    seen.clusterListOpts.length = 0;
    seen.machinesShown.length = 0;
    seen.clustersShown.length = 0;
    seen.clusters.length = 0;
  });

  it("Machines: lists Machines only from the owner's cluster", () => {
    const owner = {
      kind: 'MachineDeployment',
      cluster: 'capi-a',
      metadata: { name: 'workload-md-0', namespace: 'default' },
    } as any;

    render(<OwnedMachinesSection resource={owner} />);

    expect(seen.machineListOpts).toEqual([{ namespace: 'default', cluster: 'capi-a' }]);
    expect(seen.machinesShown).toEqual([['workload-md-0-abc']]);
  });

  it('ClusterClass Clusters: lists every namespace of its cluster and resolves the class namespace', () => {
    seen.clusters.push(
      // Uses shared/quick-start from another namespace: listed.
      capiCluster('team-a', 'a', { name: 'quick-start', namespace: 'shared' }),
      // In shared, defaulting to shared/quick-start: listed.
      capiCluster('shared', 'b', { name: 'quick-start' }),
      // In shared, but uses other/quick-start: not listed.
      capiCluster('shared', 'c', { name: 'quick-start', namespace: 'other' }),
      // Uses a different class: not listed.
      capiCluster('shared', 'd', { name: 'other-class' })
    );

    // The ClusterClass page passes its item's namespace and cluster: shared/quick-start,
    // loaded from the second selected cluster.
    render(
      <UsedClustersSection clusterClassName="quick-start" namespace="shared" cluster="capi-b" />
    );

    // No namespace: Clusters in any namespace can use this class. Only the class's cluster.
    expect(seen.clusterListOpts).toEqual([{ cluster: 'capi-b' }]);
    expect(seen.clustersShown).toEqual([['team-a/a', 'shared/b']]);
  });
});
