import { render } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClustersList } from './clusters/List';
import { KubeadmConfigsList } from './kubeadmconfigs/List';
import { KubeadmConfigTemplatesList } from './kubeadmconfigtemplates/List';
import { KubeadmControlPlanesList } from './kubeadmcontrolplanes/List';
import { MachineDeploymentsList } from './machinedeployments/List';
import { MachineHealthChecksList } from './machinehealthchecks/List';
import { MachineListRenderer } from './machines/List';
import { MachineSetsList } from './machinesets/List';

/** The props of Headlamp's `Link` that the test records. */
type LinkProps = {
  routeName: string;
  params: Record<string, string>;
  activeCluster?: string;
};

/** A column as the lists hand it to Headlamp's ResourceListView. */
type Column = string | { id?: string; render?: (item: unknown) => React.ReactNode };

/**
 * The columns that link to another object. Only these are rendered, so the test does not
 * depend on how the other columns read status from a full resource object.
 */
const LINK_COLUMNS = new Set(['cluster', 'clusterclass', 'dataSecret', 'owner']);

const links = vi.hoisted(() => [] as LinkProps[]);
const rows = vi.hoisted(() => [] as unknown[]);

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: ({
    routeName,
    params,
    activeCluster,
    children,
  }: LinkProps & { children?: React.ReactNode }) => {
    links.push({ routeName, params, activeCluster });
    return <>{children}</>;
  },
  Loader: () => null,
  StatusLabel: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  CreateResourceButton: () => null,
  // Render the link columns for every row, the way the list view would. Lists that pass
  // their own data (the Machines list) use it; the others list `rows`.
  ResourceListView: ({ columns, data }: { columns: Column[]; data?: unknown[] | null }) => (
    <>
      {(data ?? rows).map((row, rowIndex) =>
        columns.map((column, colIndex) =>
          typeof column === 'string' || !LINK_COLUMNS.has(column.id ?? '') ? null : (
            <span key={`${rowIndex}-${colIndex}`}>{column.render?.(row)}</span>
          )
        )
      )}
    </>
  ),
}));

// Skip API version discovery: every list renders straight away with v1beta1.
vi.mock('../utils/capiVersion', () => ({ useCapiApiVersion: () => 'v1beta1' }));

// The resource classes are only passed through to ResourceListView, which is mocked above,
// so stand-ins are enough. This keeps the test off the Headlamp k8s modules they import.
vi.mock('../resources/common', () => ({ getCondition: () => undefined }));
vi.mock('../resources/cluster', () => ({ Cluster: { withApiVersion: () => ({}) } }));
vi.mock('../resources/kubeadmconfig', () => ({
  KubeadmConfig: { withApiVersion: () => ({}) },
}));
vi.mock('../resources/kubeadmconfigtemplate', () => ({
  KubeadmConfigTemplate: { withApiVersion: () => ({}) },
  getKCTFailure: () => undefined,
}));
vi.mock('../resources/kubeadmcontrolplane', () => ({
  KubeadmControlPlane: { withApiVersion: () => ({}) },
  getKCPAvailableReplicas: () => undefined,
  getKCPInitialized: () => undefined,
  getKCPUpToDateReplicas: () => undefined,
}));
vi.mock('../resources/machinedeployment', () => ({
  MachineDeployment: { withApiVersion: () => ({}) },
}));
vi.mock('../resources/machinehealthcheck', () => ({
  MachineHealthCheck: { withApiVersion: () => ({}) },
}));
vi.mock('../resources/machine', () => ({ Machine: { withApiVersion: () => ({}) } }));
vi.mock('../resources/machineset', () => ({ MachineSet: { withApiVersion: () => ({}) } }));

/**
 * A Cluster API object as a multi-cluster list returns it: tagged with the Headlamp cluster
 * it was listed from, and the same name, namespace and references in every cluster.
 */
function capiObject(cluster: string) {
  return {
    cluster,
    metadata: {
      name: 'workload',
      namespace: 'default',
      labels: { 'cluster.x-k8s.io/cluster-name': 'workload' },
      // The Machines list links its first owner; the templates list finds the ClusterClass.
      ownerReferences: [
        { kind: 'MachineSet', name: 'workload-md-0-abc12' },
        { kind: 'ClusterClass', name: 'quick-start' },
      ],
    },
    spec: { topology: { class: 'quick-start' } },
    status: { dataSecretName: 'workload-bootstrap' },
  };
}

/** The `activeCluster` of every recorded link to `routeName`, in render order. */
function clustersOfLinksTo(routeName: string) {
  return links.filter(link => link.routeName === routeName).map(link => link.activeCluster);
}

describe('Cluster API list links', () => {
  beforeEach(() => {
    links.length = 0;
    rows.length = 0;
    rows.push(capiObject('cluster-a'), capiObject('cluster-b'));
  });

  it.each([
    ['Kubeadm Configs', KubeadmConfigsList],
    ['Kubeadm Config Templates', KubeadmConfigTemplatesList],
    ['Kubeadm Control Planes', KubeadmControlPlanesList],
    ['Machine Deployments', MachineDeploymentsList],
    ['Machine Health Checks', MachineHealthChecksList],
    ['Machine Sets', MachineSetsList],
  ])('%s: opens the Cluster in the cluster each row comes from', (_, List) => {
    render(<List />);

    expect(clustersOfLinksTo('capicluster')).toEqual(['cluster-a', 'cluster-b']);
  });

  it('Clusters: opens the ClusterClass in the cluster each row comes from', () => {
    render(<ClustersList />);

    expect(clustersOfLinksTo('clusterclass')).toEqual(['cluster-a', 'cluster-b']);
  });

  it('Kubeadm Config Templates: opens the ClusterClass in the cluster each row comes from', () => {
    render(<KubeadmConfigTemplatesList />);

    expect(clustersOfLinksTo('clusterclass')).toEqual(['cluster-a', 'cluster-b']);
  });

  it('Kubeadm Configs: opens the data Secret in the cluster each row comes from', () => {
    render(<KubeadmConfigsList />);

    expect(clustersOfLinksTo('secret')).toEqual(['cluster-a', 'cluster-b']);
  });

  it('Machines: opens the Cluster and the owner in the cluster each row comes from', () => {
    // The Machines list is also embedded in detail pages, so it renders the data it is given.
    const machines = rows.splice(0) as React.ComponentProps<typeof MachineListRenderer>['machines'];

    render(<MachineListRenderer MachineClass={{} as any} machines={machines} />);

    expect(clustersOfLinksTo('capicluster')).toEqual(['cluster-a', 'cluster-b']);
    expect(clustersOfLinksTo('machineset')).toEqual(['cluster-a', 'cluster-b']);
  });
});
