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
  ConditionsSection,
  DateLabel,
  DetailsGrid,
  Link,
  NameValueTable,
  SectionBox,
  SimpleTable,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { AdmissionCheck } from '../../resources/admissionCheck';
import { ClusterQueue, FlavorUsage } from '../../resources/clusterQueue';
import {
  getClusterQueueInactiveCauses,
  getResourceGroupRows,
  ResourceGroupRow,
} from '../../resources/clusterQueueFormatters';
import { ResourceFlavor } from '../../resources/resourceFlavor';
import type { PendingWorkloadSummaryItem } from '../../resources/workloadFormatters';
import { kueueRouteNames } from '../../utils/kueueRoutes';
import { usePendingWorkloads } from '../../utils/kueueVisibility';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import {
  renderAdmissionCheckLink,
  renderCohortLink,
  renderLocalQueueLink,
  renderResourceFlavorLink,
} from '../common/KueueResourceLinks';
import { RelatedLocalQueuesSection, RelatedWorkloadsSection } from '../common/RelatedResources';

/** Flattened row rendered for status flavor reservations or flavor usage. */
interface FlavorUsageRow {
  /** ResourceFlavor name reported by ClusterQueue status. */
  flavor: string;
  /** Resource name reported under the flavor. */
  resource: string;
  /** Total reserved or used quantity for the resource. */
  total?: string | number;
  /** Quantity currently borrowed from the cohort. */
  borrowed?: string | number;
}

/** Admission check row from spec.admissionChecksStrategy or the v1beta1 spec.admissionChecks. */
interface AdmissionCheckRow {
  /** AdmissionCheck resource name. */
  name: string;
  /** Flavor names this AdmissionCheck applies to; empty means all flavors. */
  flavors: string[];
}

/** Convert status flavor usage or reservation entries into table rows. */
function getFlavorUsageRows(flavorUsage?: FlavorUsage[] | null): FlavorUsageRow[] {
  return (flavorUsage ?? []).flatMap(flavor => {
    if (!flavor.resources?.length) {
      return [
        {
          flavor: flavor.name,
          resource: '-',
        },
      ];
    }

    return flavor.resources.map(resource => ({
      flavor: flavor.name,
      resource: resource.name,
      total: resource.total,
      borrowed: resource.borrowed,
    }));
  });
}

/** Extract admission checks and their flavor scope from the ClusterQueue spec. */
function getAdmissionCheckRows(clusterQueue: ClusterQueue): AdmissionCheckRow[] {
  return (
    clusterQueue.admissionChecksStrategy.admissionChecks?.map(check => ({
      name: check.name,
      flavors: check.onFlavors || [],
    })) || []
  );
}

/** Build the extra detail section that shows spec.resourceGroups as a table. */
function getResourceGroupsSection(clusterQueue: ClusterQueue, t: (key: string) => string) {
  const rows = getResourceGroupRows(clusterQueue.resourceGroups);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'resource-groups',
    section: (
      <SectionBox title={t('Resource Groups')}>
        <SimpleTable
          data={rows}
          columns={[
            {
              label: t('Group'),
              getter: (row: ResourceGroupRow) => row.group,
            },
            {
              label: t('Covered Resources'),
              getter: (row: ResourceGroupRow) => row.coveredResources,
            },
            {
              label: t('ResourceFlavor'),
              getter: (row: ResourceGroupRow) =>
                row.flavor === '-'
                  ? '-'
                  : renderResourceFlavorLink(row.flavor, clusterQueue.cluster),
            },
            {
              label: t('Resource'),
              getter: (row: ResourceGroupRow) => row.resource,
            },
            {
              label: t('Nominal Quota'),
              getter: (row: ResourceGroupRow) => row.nominalQuota,
            },
            {
              label: t('Borrowing Limit'),
              getter: (row: ResourceGroupRow) => row.borrowingLimit ?? '-',
            },
            {
              label: t('Lending Limit'),
              getter: (row: ResourceGroupRow) => row.lendingLimit ?? '-',
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Build a table section for ClusterQueue status flavor reservations or usage. */
function getFlavorUsageSection(
  title: string,
  id: string,
  flavorUsage: FlavorUsage[] | undefined,
  t: (key: string) => string,
  cluster?: string
) {
  const rows = getFlavorUsageRows(flavorUsage);

  if (rows.length === 0) {
    return null;
  }

  return {
    id,
    section: (
      <SectionBox title={title}>
        <SimpleTable
          data={rows}
          columns={[
            {
              label: t('ResourceFlavor'),
              getter: (row: FlavorUsageRow) =>
                row.flavor === '-' ? '-' : renderResourceFlavorLink(row.flavor, cluster),
            },
            {
              label: t('Resource'),
              getter: (row: FlavorUsageRow) => row.resource,
            },
            {
              label: t('Total'),
              getter: (row: FlavorUsageRow) => row.total ?? '-',
            },
            {
              label: t('Borrowed'),
              getter: (row: FlavorUsageRow) => row.borrowed ?? '-',
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Build the extra detail section for configured admission checks. */
function getAdmissionChecksSection(clusterQueue: ClusterQueue, t: (key: string) => string) {
  const rows = getAdmissionCheckRows(clusterQueue);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'admission-checks',
    section: (
      <SectionBox title={t('Admission Checks')}>
        <SimpleTable
          data={rows}
          columns={[
            {
              label: t('Name'),
              getter: (row: AdmissionCheckRow) =>
                renderAdmissionCheckLink(row.name, clusterQueue.cluster),
            },
            {
              label: t('ResourceFlavors'),
              getter: (row: AdmissionCheckRow) =>
                row.flavors.length ? (
                  <>
                    {row.flavors.map((flavor, index) => (
                      <span key={flavor}>
                        {index > 0 ? ', ' : ''}
                        {renderResourceFlavorLink(flavor, clusterQueue.cluster)}
                      </span>
                    ))}
                  </>
                ) : (
                  t('All flavors')
                ),
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/**
 * Pending Workloads in the order Kueue will try them, from the visibility API.
 * Renders nothing when the API is not served, access is denied, or nothing is pending.
 */
function PendingWorkloadsSection(props: { clusterQueue: ClusterQueue }) {
  const { clusterQueue } = props;
  const items = usePendingWorkloads(
    `clusterqueues/${clusterQueue.metadata.name}/pendingworkloads`,
    clusterQueue.cluster
  );

  if (!items?.length) {
    return null;
  }

  return (
    <SectionBox title="Pending Workloads in Admission Order">
      <SimpleTable
        data={items}
        columns={[
          {
            label: 'Position',
            getter: (item: PendingWorkloadSummaryItem) => item.positionInClusterQueue + 1,
          },
          {
            label: 'Workload',
            getter: (item: PendingWorkloadSummaryItem) => (
              <Link
                routeName={kueueRouteNames.workloadDetail}
                params={{ namespace: item.metadata.namespace, name: item.metadata.name }}
                activeCluster={clusterQueue.cluster}
              >
                {item.metadata.name}
              </Link>
            ),
          },
          {
            label: 'Namespace',
            getter: (item: PendingWorkloadSummaryItem) => item.metadata.namespace || '-',
          },
          {
            label: 'LocalQueue',
            getter: (item: PendingWorkloadSummaryItem) =>
              renderLocalQueueLink(
                item.localQueueName,
                item.metadata.namespace,
                clusterQueue.cluster
              ),
          },
          {
            label: 'Priority',
            getter: (item: PendingWorkloadSummaryItem) => item.priority ?? '-',
          },
          {
            label: 'Age',
            getter: (item: PendingWorkloadSummaryItem) =>
              item.metadata.creationTimestamp ? (
                <DateLabel date={item.metadata.creationTimestamp} format="mini" />
              ) : (
                '-'
              ),
          },
        ]}
      />
    </SectionBox>
  );
}

/** Explain an inactive ClusterQueue, naming every missing or inactive reference. */
function ClusterQueueInactiveTable(props: { clusterQueue: ClusterQueue }) {
  const { clusterQueue } = props;
  // A list that cannot be read reports nothing missing. useList keeps returning its last
  // list after a refresh fails, so a list with an error is treated as unknown too.
  const [flavors, flavorsError] = ResourceFlavor.useList({ cluster: clusterQueue.cluster });
  const [admissionChecks, admissionChecksError] = AdmissionCheck.useList({
    cluster: clusterQueue.cluster,
  });
  const causes = getClusterQueueInactiveCauses(
    clusterQueue.activeCondition,
    clusterQueue.resourceGroups,
    clusterQueue.admissionChecksStrategy,
    flavorsError ? undefined : flavors?.map(flavor => flavor.metadata.name),
    admissionChecksError
      ? undefined
      : admissionChecks?.map(check => ({
          name: check.metadata.name,
          active: check.activeCondition?.status === 'True',
        }))
  );

  if (!causes) {
    return null;
  }

  return (
    <NameValueTable
      rows={[
        {
          name: 'Reason',
          value: <StatusLabel status="warning">{causes.reason || 'Unknown'}</StatusLabel>,
        },
        { name: 'What it means', value: causes.explanation, hide: !causes.explanation },
        { name: 'Kueue message', value: causes.message, hide: !causes.message },
        // Missing references are plain names, since a link would open a page that does not exist.
        {
          name: 'Missing ResourceFlavors',
          value: causes.missingFlavors.join(', '),
          hide: !causes.missingFlavors.length,
        },
        {
          name: 'Missing AdmissionChecks',
          value: causes.missingAdmissionChecks.join(', '),
          hide: !causes.missingAdmissionChecks.length,
        },
        {
          name: 'Inactive AdmissionChecks',
          value: causes.inactiveAdmissionChecks.map(name => (
            <div key={name}>{renderAdmissionCheckLink(name, clusterQueue.cluster)}</div>
          )),
          hide: !causes.inactiveAdmissionChecks.length,
        },
      ]}
    />
  );
}

/** Build the section explaining why the ClusterQueue cannot admit Workloads. */
function getInactiveSection(clusterQueue: ClusterQueue) {
  if (clusterQueue.activeCondition?.status !== 'False') {
    return null;
  }

  return {
    id: 'inactive',
    section: (
      <SectionBox title="Why is this ClusterQueue inactive?">
        <ClusterQueueInactiveTable clusterQueue={clusterQueue} />
      </SectionBox>
    ),
  };
}

/** Build the standard Headlamp conditions section for ClusterQueue status. */
function getConditionsSection(clusterQueue: ClusterQueue) {
  if (!clusterQueue.conditions.length) {
    return null;
  }

  return {
    id: 'conditions',
    section: <ConditionsSection resource={clusterQueue.jsonData} />,
  };
}

/** Detail view for a cluster-scoped Kueue ClusterQueue resource. */
export default function ClusterQueueDetail(props: { name?: string; cluster?: string }) {
  const { t } = useTranslation();
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={ClusterQueue}
      resourceLabel={t('ClusterQueues')}
      verb="get"
      cluster={cluster}
    >
      <DetailsGrid
        resourceType={ClusterQueue}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={clusterQueue =>
          clusterQueue
            ? [
                {
                  name: t('Cohort'),
                  value: renderCohortLink(clusterQueue.spec.cohortName, clusterQueue.cluster),
                },
                {
                  name: t('Queueing Strategy'),
                  value: clusterQueue.queueingStrategy,
                },
                {
                  name: t('Stop Policy'),
                  value: clusterQueue.stopPolicy,
                },
                {
                  name: t('Namespace Selector'),
                  value: clusterQueue.namespaceSelectorDisplay,
                },
                {
                  name: t('Pending Workloads'),
                  value: clusterQueue.pendingWorkloads,
                },
                {
                  name: t('Admitted Workloads'),
                  value: clusterQueue.admittedWorkloads,
                },
                {
                  name: t('Reserving Workloads'),
                  value: clusterQueue.reservingWorkloads,
                },
                {
                  name: t('Status'),
                  value: clusterQueue.statusDisplay,
                },
                {
                  name: t('Referenced ResourceFlavors'),
                  value: clusterQueue.referencedFlavorNamesDisplay,
                },
                {
                  name: t('Preemption'),
                  value: clusterQueue.preemptionDisplay,
                },
                {
                  name: t('Flavor Fungibility'),
                  value: clusterQueue.flavorFungibilityDisplay,
                },
                {
                  name: t('Fair Sharing'),
                  value: clusterQueue.fairSharingDisplay,
                },
                {
                  name: t('Admission Scope'),
                  value: clusterQueue.admissionScopeDisplay,
                },
                {
                  name: t('Concurrent Admission'),
                  value: clusterQueue.concurrentAdmissionPolicyDisplay,
                },
              ]
            : []
        }
        extraSections={clusterQueue =>
          clusterQueue
            ? [
                getInactiveSection(clusterQueue),
                getConditionsSection(clusterQueue),
                getResourceGroupsSection(clusterQueue, t),
                getAdmissionChecksSection(clusterQueue, t),
                {
                  id: 'pending-workloads-order',
                  section: <PendingWorkloadsSection clusterQueue={clusterQueue} />,
                },
                getFlavorUsageSection(
                  t('Flavor Reservations'),
                  'flavor-reservations',
                  clusterQueue.status.flavorsReservation,
                  t,
                  clusterQueue.cluster
                ),
                getFlavorUsageSection(
                  t('Flavor Usage'),
                  'flavor-usage',
                  clusterQueue.status.flavorsUsage,
                  t,
                  clusterQueue.cluster
                ),
                {
                  id: 'related-local-queues',
                  section: (
                    <RelatedLocalQueuesSection
                      clusterQueueName={clusterQueue.metadata.name}
                      cluster={clusterQueue.cluster}
                    />
                  ),
                },
                {
                  id: 'related-workloads',
                  section: (
                    <RelatedWorkloadsSection
                      clusterQueueName={clusterQueue.metadata.name}
                      cluster={clusterQueue.cluster}
                    />
                  ),
                },
              ].filter(Boolean)
            : []
        }
      />
    </KueueAdminResourceAccess>
  );
}
