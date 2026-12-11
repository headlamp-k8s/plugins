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

import {
  CreateResourceButton,
  Link,
  Loader,
  ResourceListView,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { ApiError } from '@kinvolk/headlamp-plugin/lib/k8s/api/v2/ApiError';
import { useMemo } from 'react';
import { getCondition } from '../../resources/common';
import { Machine } from '../../resources/machine';
import { useCapiApiVersion } from '../../utils/capiVersion';
import { getPhaseStatus } from '../common/util';
import { renderConditionStatus } from '../common/util';

const OWNER_ROUTE: Record<string, string> = {
  KubeadmControlPlane: 'kubeadmcontrolplane',
  MachineSet: 'machineset',
  MachineDeployment: 'machinedeployment',
  MachinePool: 'machinepool',
};

/**
 * Helper to generate a link to the owner of a machine.
 * Supports KCP, MachineSet, MachineDeployment, and MachinePool.
 *
 * @param machine - The machine object or a partial object with metadata. Its `cluster`, when
 *   set, is the Headlamp cluster the machine was listed from, so the link opens the owner there.
 * @returns A Link component, the owner name as text, or null if no owner exists.
 */
function getOwnerLink(machine: {
  cluster?: string;
  metadata?: { ownerReferences?: Array<{ kind?: string; name?: string }>; namespace?: string };
}) {
  const owner = machine.metadata?.ownerReferences?.[0];
  if (!owner?.kind || !owner?.name) return null;
  const routeName = OWNER_ROUTE[owner.kind];
  if (!routeName) return owner.name;
  return (
    <Link
      routeName={routeName}
      params={{
        name: owner.name,
        namespace: machine.metadata?.namespace ?? '',
      }}
      activeCluster={machine.cluster}
    >
      {owner.name}
    </Link>
  );
}

export interface MachineListRendererProps {
  MachineClass: typeof Machine;
  machines: Machine[] | null;
  errors?: ApiError[] | null;
  hideColumns?: ('namespace' | 'owner' | 'version')[];
  showCreateButton?: boolean;
}

/**
 * Renders the machine list using Headlamp's ResourceListView.
 * Supports versioned machine classes and optional column hiding.
 *
 * @param props - Component properties.
 * @param props.MachineClass - The machine resource class.
 * @param props.machines - The list of machine objects to display.
 * @param props.errors - Any API errors encountered during fetch.
 * @param props.hideColumns - Optional list of columns to hide.
 * @param props.showCreateButton - Whether to show the resource creation button.
 */
export function MachineListRenderer(props: MachineListRendererProps) {
  const { MachineClass, machines, errors, hideColumns = [], showCreateButton = false } = props;
  return (
    <ResourceListView
      title="Machines"
      hideColumns={hideColumns}
      data={machines}
      headerProps={
        showCreateButton
          ? {
              titleSideActions: [
                <CreateResourceButton key="create" resourceClass={MachineClass} />,
              ],
            }
          : undefined
      }
      columns={[
        'name',
        'namespace',
        {
          id: 'cluster',
          label: 'Cluster',
          getValue: machine => machine.metadata?.labels?.['cluster.x-k8s.io/cluster-name'],
          render: machine => (
            <Link
              routeName="capicluster"
              params={{
                name: machine.metadata?.labels?.['cluster.x-k8s.io/cluster-name'],
                namespace: machine.metadata?.namespace,
              }}
              activeCluster={machine.cluster}
            >
              {machine.metadata?.labels?.['cluster.x-k8s.io/cluster-name']}
            </Link>
          ),
        },
        {
          id: 'role',
          label: 'Role',
          getValue: machine => {
            const owners = machine.metadata?.ownerReferences ?? [];
            const isControlPlane = owners.some(
              (ref: { kind?: string }) => ref.kind === 'KubeadmControlPlane'
            );
            return isControlPlane ? 'Control Plane' : 'Worker';
          },
        },
        {
          id: 'providerID',
          label: 'Provider ID',
          getValue: machine => machine.spec?.providerID ?? '-',
        },
        {
          id: 'phase',
          label: 'Phase',
          getValue: machine => machine.status?.phase ?? '-',
          render: machine => {
            const phase = machine.status?.phase;
            if (!phase) return '-';
            return <StatusLabel status={getPhaseStatus(phase)}>{phase}</StatusLabel>;
          },
        },
        {
          id: 'ready',
          label: 'Ready',
          getValue: (m: Machine) => {
            const cond = getCondition(m.conditions, 'Ready');
            if (!cond) return '0/1';
            return cond?.status;
          },
          render: (m: Machine) =>
            renderConditionStatus(undefined, getCondition(m.conditions, 'Ready'), {
              trueLabel: '1/1',
              falseLabel: '0/1',
              trueStatus: 'success',
              falseStatus: 'error',
              unknownLabel: '0/1',
              unknownStatus: 'error',
            }),
        },
        {
          id: 'owner',
          label: 'Owner',
          getValue: machine => machine.metadata?.ownerReferences?.[0]?.name ?? '-',
          render: machine => getOwnerLink(machine) ?? '-',
        },
        {
          id: 'version',
          label: 'Version',
          getValue: machine => machine.spec?.version ?? '-',
        },
        'age',
      ]}
      errors={errors}
    />
  );
}

interface MachinesListWithDataProps {
  MachineClass: typeof Machine;
}

/**
 * Data-fetching wrapper for the machine list.
 *
 * @param props - Component properties.
 * @param props.MachineClass - The machine resource class bound to a specific API version.
 */
function MachinesListWithData({ MachineClass }: MachinesListWithDataProps) {
  const [machines, error] = MachineClass.useList();
  return (
    <MachineListRenderer
      MachineClass={MachineClass}
      machines={machines}
      errors={error ? [error] : null}
      showCreateButton
    />
  );
}

/**
 * Main entry point for the Machines list view.
 * Detects the CAPI version and renders the list with the correct resource class.
 */
export function MachinesList() {
  const version = useCapiApiVersion(Machine.crdName, 'v1beta1');
  const VersionedMachine = useMemo(
    () => (version ? Machine.withApiVersion(version) : Machine),
    [version]
  );
  if (!version) return <Loader title="Detecting Cluster API version" />;

  return <MachinesListWithData MachineClass={VersionedMachine} />;
}
