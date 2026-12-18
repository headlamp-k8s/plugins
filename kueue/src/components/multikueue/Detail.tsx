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

import { ConditionsSection, DetailsGrid } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { MultiKueueCluster } from '../../resources/multiKueueCluster';
import { renderMultiKueueConnectionStatus } from '../../resources/multiKueueClusterFormatters';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

function getConditionsSection(cluster: MultiKueueCluster) {
  if (!cluster.conditions.length) {
    return null;
  }

  return {
    id: 'conditions',
    section: <ConditionsSection resource={cluster.jsonData} />,
  };
}

export default function MultiKueueClusterDetail(props: { name?: string; cluster?: string }) {
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={MultiKueueCluster}
      resourceLabel="MultiKueueClusters"
      verb="get"
      cluster={cluster}
    >
      <DetailsGrid
        resourceType={MultiKueueCluster}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={multiKueueCluster =>
          multiKueueCluster
            ? [
                {
                  name: 'KubeConfig Location',
                  value: multiKueueCluster.kubeConfigLocation,
                },
                {
                  name: 'Location Type',
                  value: multiKueueCluster.kubeConfigType,
                },
                {
                  name: 'Connection Status',
                  value: renderMultiKueueConnectionStatus(multiKueueCluster.activeCondition),
                },
              ]
            : []
        }
        extraSections={multiKueueCluster =>
          multiKueueCluster
            ? [getConditionsSection(multiKueueCluster)].filter(
                (s): s is NonNullable<typeof s> => s !== null
              )
            : []
        }
      />
    </KueueAdminResourceAccess>
  );
}
