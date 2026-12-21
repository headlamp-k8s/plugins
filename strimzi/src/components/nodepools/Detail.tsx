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

import React from 'react';
import {
  ConditionsSection,
  DetailsGrid,
  Link,
  NameValueTable,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { KafkaNodePool } from '../../resources/kafkaNodePool';
import { storageVolumes, volumeSize } from '../../utils/nodePool';
import { NodePoolRoles } from './NodePoolRoles';

function resourceText(values: Record<string, string> | undefined): string {
  if (!values) return '-';
  const text = Object.entries(values)
    .map(([key, value]) => `${key}: ${value}`)
    .join(', ');
  return text || '-';
}

/** Detail page for a single `KafkaNodePool` resource. */
export function KafkaNodePoolDetail(props: { namespace?: string; name?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={KafkaNodePool}
      name={name}
      namespace={namespace}
      withEvents
      extraInfo={item =>
        item
          ? [
              {
                name: 'Kafka cluster',
                value: item.kafkaClusterName ? (
                  <Link
                    routeName="Kafka Cluster"
                    params={{ namespace: item.getNamespace(), name: item.kafkaClusterName }}
                    activeCluster={item.cluster}
                  >
                    {item.kafkaClusterName}
                  </Link>
                ) : (
                  '-'
                ),
              },
              { name: 'Roles', value: <NodePoolRoles roles={item.roles} /> },
              { name: 'Desired replicas', value: item.desiredReplicas },
              { name: 'Current replicas', value: item.status?.replicas ?? '-' },
              { name: 'Node IDs', value: item.nodeIdsDisplay },
            ]
          : []
      }
      extraSections={item =>
        item
          ? [
              {
                id: 'storage',
                section: (
                  <SectionBox title="Storage">
                    <SimpleTable
                      columns={[
                        { label: 'ID', getter: row => row.id ?? '-' },
                        { label: 'Type', getter: row => row.type },
                        { label: 'Size', getter: row => volumeSize(row) ?? '-' },
                        { label: 'Storage class', getter: row => row.class ?? '-' },
                        { label: 'KRaft metadata', getter: row => row.kraftMetadata ?? '-' },
                        {
                          label: 'Delete claim',
                          getter: row =>
                            row.deleteClaim === undefined ? '-' : String(row.deleteClaim),
                        },
                      ]}
                      data={storageVolumes(item.spec?.storage)}
                      emptyMessage="No storage configured."
                    />
                  </SectionBox>
                ),
              },
              {
                id: 'resources',
                section: (
                  <SectionBox title="Resources">
                    <NameValueTable
                      rows={[
                        { name: 'Requests', value: resourceText(item.spec?.resources?.requests) },
                        { name: 'Limits', value: resourceText(item.spec?.resources?.limits) },
                      ]}
                    />
                  </SectionBox>
                ),
              },
              {
                id: 'conditions',
                section: <ConditionsSection resource={item?.jsonData} />,
              },
            ]
          : []
      }
    />
  );
}
