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
  DateLabel,
  Link,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import type { PendingWorkloadSummaryItem } from '../../resources/workloadFormatters';
import { kueueRouteNames } from '../../utils/kueueRoutes';
import { usePendingWorkloads } from '../../utils/kueueVisibility';
import { renderLocalQueueLink } from './KueueResourceLinks';

type QueueProps = { cluster?: string } & (
  | { clusterQueueName: string }
  | { localQueueName: string; namespace?: string }
);

/** Show the order reported by Kueue, scoped to the queue being viewed. */
export default function PendingWorkloadsSection(props: QueueProps) {
  const { cluster } = props;
  const local = 'localQueueName' in props;
  if (local && !props.namespace) {
    return null;
  }
  const path = local
    ? `namespaces/${props.namespace}/localqueues/${props.localQueueName}/pendingworkloads`
    : `clusterqueues/${props.clusterQueueName}/pendingworkloads`;

  // Remount before rendering a different queue so old rows never link to the new cluster.
  return (
    <PendingWorkloadsTable
      key={`${cluster}|${path}`}
      path={path}
      cluster={cluster}
      namespace={local ? props.namespace : undefined}
    />
  );
}

function PendingWorkloadsTable({
  path,
  cluster,
  namespace,
}: {
  path: string;
  cluster?: string;
  namespace?: string;
}) {
  const items = usePendingWorkloads(path, cluster);
  if (!items?.length) {
    return null;
  }

  const clusterColumns = [
    {
      label: 'Namespace',
      getter: (item: PendingWorkloadSummaryItem) => item.metadata.namespace || '-',
    },
    {
      label: 'LocalQueue',
      getter: (item: PendingWorkloadSummaryItem) =>
        renderLocalQueueLink(item.localQueueName, item.metadata.namespace, cluster),
    },
  ];

  return (
    <SectionBox title="Pending Workloads in Admission Order">
      <SimpleTable
        data={items}
        columns={[
          {
            label: 'Position',
            getter: (item: PendingWorkloadSummaryItem) =>
              (namespace ? item.positionInLocalQueue : item.positionInClusterQueue) + 1,
          },
          {
            label: 'Workload',
            getter: (item: PendingWorkloadSummaryItem) => (
              <Link
                routeName={kueueRouteNames.workloadDetail}
                params={{
                  namespace: namespace ?? item.metadata.namespace,
                  name: item.metadata.name,
                }}
                activeCluster={cluster}
              >
                {item.metadata.name}
              </Link>
            ),
          },
          ...(namespace ? [] : clusterColumns),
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
