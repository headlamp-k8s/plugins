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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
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
 * @param machine - The machine object or a partial object with metadata.
 * @returns A Link component, the owner name as text, or null if no owner exists.
 */
function getOwnerLink(machine: {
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
  const { t } = useTranslation();
  const { MachineClass, machines, errors, hideColumns = [], showCreateButton = false } = props;
  return (
    <ResourceListView
      title={t('Machines')}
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
          label: t('Cluster'),
          getValue: machine => machine.metadata?.labels?.['cluster.x-k8s.io/cluster-name'],
          render: machine => (
            <Link
              routeName="capicluster"
              params={{
                name: machine.metadata?.labels?.['cluster.x-k8s.io/cluster-name'],
                namespace: machine.metadata?.namespace,
              }}
            >
              {machine.metadata?.labels?.['cluster.x-k8s.io/cluster-name']}
            </Link>
          ),
        },
        {
          id: 'role',
          label: t('Role'),
          getValue: machine => {
            const owners = machine.metadata?.ownerReferences ?? [];
            const isControlPlane = owners.some(
              (ref: { kind?: string }) => ref.kind === 'KubeadmControlPlane'
            );
            return isControlPlane ? t('Control Plane') : t('Worker');
          },
        },
        {
          id: 'providerID',
          label: t('Provider ID'),
          getValue: machine => machine.spec?.providerID ?? '-',
        },
        {
          id: 'phase',
          label: t('Phase'),
          getValue: machine => machine.status?.phase ?? '-',
          render: machine => {
            const phase = machine.status?.phase;
            if (!phase) return '-';
            return <StatusLabel status={getPhaseStatus(phase)}>{phase}</StatusLabel>;
          },
        },
        {
          id: 'ready',
          label: t('Ready'),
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
          label: t('Owner'),
          getValue: machine => machine.metadata?.ownerReferences?.[0]?.name ?? '-',
          render: machine => getOwnerLink(machine) ?? '-',
        },
        {
          id: 'version',
          label: t('Version'),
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
  const { t } = useTranslation();
  const version = useCapiApiVersion(Machine.crdName, 'v1beta1');
  const VersionedMachine = useMemo(
    () => (version ? Machine.withApiVersion(version) : Machine),
    [version]
  );
  if (!version) return <Loader title={t('Detecting Cluster API version')} />;

  return <MachinesListWithData MachineClass={VersionedMachine} />;
}
