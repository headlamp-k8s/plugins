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
  DetailsGrid,
  Link,
  NameValueTable,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { useParams } from 'react-router-dom';
import CustomObjectEventList from '../common/EventList';
import { nodeClaimClass } from './List';

export function ScalingDetailView(props: { name?: string }) {
  const { t } = useTranslation();
  const params = useParams<{ name: string }>();

  const { name = params.name } = props;
  const NodeClaimClass = nodeClaimClass();

  return (
    <DetailsGrid
      resourceType={NodeClaimClass}
      name={name}
      withEvents
      extraInfo={item => {
        const conditionsLength = item.jsonData.status?.conditions?.length || 0;
        const nodepool = item.jsonData.metadata?.ownerReferences?.find(x => x.kind === 'NodePool');

        return (
          item && [
            {
              name: t('UID'),
              value: item.jsonData.metadata?.uid || '-',
            },
            {
              name: t('NodePool'),
              value: (
                <Link
                  routeName={'nodepools-detail'}
                  params={{
                    name: nodepool?.name,
                  }}
                >
                  {nodepool?.name || '-'}
                </Link>
              ),
            },
            {
              name: t('Status'),
              value: (
                <StatusLabel>
                  {item.jsonData.status?.conditions?.[conditionsLength - 1]?.reason || '-'}
                </StatusLabel>
              ),
            },
            {
              name: t('Instance Type'),
              value: item.jsonData.metadata?.labels?.['node.kubernetes.io/instance-type'] || '-',
            },
            {
              name: t('Capacity Type'),
              value: item.jsonData.metadata?.labels?.['karpenter.sh/capacity-type'] || '-',
            },
          ]
        );
      }}
      extraSections={item =>
        item && [
          {
            id: 'karpenter-scaling-pods',
            section: (
              <CustomObjectEventList
                source="karpenter"
                kind="Pod"
                reason="Nominated"
                title={t('Pod Placement Decisions')}
              />
            ),
          },
          {
            id: 'resources',
            section: (
              <SectionBox title={t('Resource Requested')}>
                <NameValueTable
                  rows={[
                    {
                      name: t('CPU'),
                      value: item.jsonData.spec?.resources?.requests?.cpu || '-',
                    },
                    {
                      name: t('Pods'),
                      value: item.jsonData.spec?.resources?.requests?.pods || '-',
                    },
                  ]}
                />
              </SectionBox>
            ),
          },
          {
            id: 'resources',
            section: (
              <SectionBox title={t('Resource Allocated')}>
                <NameValueTable
                  rows={[
                    {
                      name: t('CPU'),
                      value: item.jsonData.status?.allocatable?.cpu || '-',
                    },
                    {
                      name: t('Pods'),
                      value: item.jsonData.status?.allocatable?.pods || '-',
                    },
                  ]}
                />
              </SectionBox>
            ),
          },
          {
            id: 'conditions',
            section: <ConditionsSection resource={item.jsonData} />,
          },
          {
            id: 'karpenter-scaling-pods',
            section: (
              <CustomObjectEventList source="karpenter" kind="Node" title={t('Node Decisions')} />
            ),
          },
        ]
      }
    />
  );
}
