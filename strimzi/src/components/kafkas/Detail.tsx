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
  NameValueTable,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { Kafka } from '../../resources/kafka';
import { KafkaNodePoolsSection } from '../nodepools/KafkaNodePoolsSection';

export function KafkaDetail(props: { namespace?: string; name?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={Kafka}
      name={name}
      namespace={namespace}
      withEvents
      extraInfo={item =>
        item
          ? [
              { name: 'Mode', value: item.clusterMode },
              { name: 'Kafka Version', value: item.kafkaVersion },
              { name: 'Replicas', value: item.replicasDisplay },
              { name: 'Status', value: String(item.readyStatus ?? 'Unknown') },
            ]
          : []
      }
      extraSections={item =>
        item
          ? [
              {
                id: 'spec',
                section: (
                  <SectionBox title="Spec">
                    <NameValueTable
                      rows={[
                        { name: 'Kafka replicas', value: item.kafkaReplicas ?? '-' },
                        { name: 'ZooKeeper replicas', value: item.zookeeperReplicas ?? '-' },
                      ]}
                    />
                  </SectionBox>
                ),
              },
              ...(item.nodePoolNames.length > 0
                ? [{ id: 'nodepools', section: <KafkaNodePoolsSection kafka={item} /> }]
                : []),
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
