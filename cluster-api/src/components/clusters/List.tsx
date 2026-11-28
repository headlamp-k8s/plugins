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
  Link,
  Loader,
  ResourceListView,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { Cluster } from '../../resources/cluster';
import { getCondition } from '../../resources/common';
import { useCapiApiVersion } from '../../utils/capiVersion';
import { getClusterClassNamespace } from '../../utils/clusterClass';
import { getPhaseStatus } from '../common/util';
import { renderConditionStatus } from '../common/util';

interface ClustersListWithDataProps {
  ClusterClass: typeof Cluster;
}

/**
 * Renders the cluster list view using the provided Cluster class (versioned).
 *
 * @param props - Component properties.
 * @param props.ClusterClass - The Cluster resource class to use for fetching.
 */
function ClustersListWithData({ ClusterClass }: ClustersListWithDataProps) {
  return (
    <ResourceListView
      title="Clusters"
      resourceClass={ClusterClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'clusterclass',
          label: 'Cluster Class',
          getValue: cluster =>
            cluster.spec?.topology?.class ?? cluster.spec?.topology?.classRef?.name ?? '-',
          render: cluster => {
            const className =
              cluster.spec?.topology?.class ?? cluster.spec?.topology?.classRef?.name;
            if (!className) return '-';
            return (
              <Link
                routeName="clusterclass"
                params={{
                  name: className,
                  namespace: getClusterClassNamespace(cluster.jsonData),
                }}
              >
                {className}
              </Link>
            );
          },
        },

        {
          id: 'cpreplicas',
          label: 'CP Replicas',
          getValue: cluster =>
            `${cluster.controlPlaneStatus?.readyReplicas ?? 0}/${
              cluster.controlPlaneStatus?.desiredReplicas ?? 0
            }`,
          render: cluster => {
            const ready = cluster.controlPlaneStatus?.readyReplicas ?? 0;
            const desired = cluster.controlPlaneStatus?.desiredReplicas ?? 0;
            const isReady = ready === desired && desired > 0;
            return (
              <StatusLabel status={isReady ? 'success' : 'warning'}>
                {ready}/{desired}
              </StatusLabel>
            );
          },
        },
        {
          id: 'wreplicas',
          label: 'Workers Replicas',
          getValue: cluster =>
            `${cluster.workerStatus?.readyReplicas ?? 0}/${
              cluster.workerStatus?.desiredReplicas ?? 0
            }`,
          render: cluster => {
            const ready = cluster.workerStatus?.readyReplicas ?? 0;
            const desired = cluster.workerStatus?.desiredReplicas ?? 0;
            const isReady = ready === desired && desired > 0;
            return (
              <StatusLabel status={isReady ? 'success' : 'warning'}>
                {ready}/{desired}
              </StatusLabel>
            );
          },
        },
        {
          id: 'phase',
          label: 'Phase',
          getValue: cluster => cluster.status?.phase ?? '-',
          render: cluster => {
            const phase = cluster.status?.phase;
            if (!phase) return '-';
            return <StatusLabel status={getPhaseStatus(phase)}>{phase}</StatusLabel>;
          },
        },
        {
          id: 'Available',
          label: 'Available',
          getValue: (c: Cluster) => {
            const cond =
              getCondition(c.conditions, 'Available') || getCondition(c.conditions, 'Ready'); // ready only in v1beta1
            if (!cond) return 'Unknown';
            return cond?.status;
          },
          render: (c: Cluster) => {
            const cond =
              getCondition(c.conditions, 'Available') || getCondition(c.conditions, 'Ready');
            return renderConditionStatus(undefined, cond, {
              trueLabel: 'true',
              falseLabel: 'false',
              trueStatus: 'success',
              falseStatus: 'error',
            });
          },
        },
        {
          id: 'version',
          label: 'Version',
          getValue: cluster => cluster.spec?.topology?.version ?? '-',
        },
        'age',
      ]}
    />
  );
}

/**
 * Main entry point for the Cluster list view.
 * Handles API version detection and passes the versioned class to the renderer.
 */
export function ClustersList() {
  const version = useCapiApiVersion(Cluster.crdName, 'v1beta1');
  const VersionedCluster = useMemo(
    () => (version ? Cluster.withApiVersion(version) : Cluster),
    [version]
  );
  if (!version) return <Loader title="Detecting Cluster API version" />;
  return <ClustersListWithData ClusterClass={VersionedCluster} />;
}
