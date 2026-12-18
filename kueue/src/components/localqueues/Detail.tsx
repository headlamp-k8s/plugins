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
import { ConditionsSection, DetailsGrid } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { LocalQueue } from '../../resources/localQueue';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import { renderClusterQueueLink } from '../common/KueueResourceLinks';
import { RelatedWorkloadsSection } from '../common/RelatedResources';

/** Build the standard Headlamp conditions section for LocalQueue status. */
function getConditionsSection(localQueue: LocalQueue) {
  if (!localQueue.conditions.length) {
    return null;
  }

  return {
    id: 'conditions',
    section: <ConditionsSection resource={localQueue.jsonData} />,
  };
}

export default function LocalQueueDetail(props: {
  name?: string;
  namespace?: string;
  cluster?: string;
}) {
  const { t } = useTranslation();
  const params = useParams<{ namespace: string; name: string }>();
  const { name = params.name, namespace = params.namespace, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={LocalQueue}
      resourceLabel={t('LocalQueues')}
      verb="get"
      namespace={namespace}
      cluster={cluster}
      accessDescription={t('Kueue LocalQueues are namespaced user queue resources.')}
    >
      <DetailsGrid
        resourceType={LocalQueue}
        name={name}
        cluster={cluster}
        namespace={namespace}
        withEvents
        extraInfo={localQueue =>
          localQueue
            ? [
                {
                  name: t('ClusterQueue'),
                  value: renderClusterQueueLink(localQueue.clusterQueueName, localQueue.cluster),
                },
                {
                  name: t('Stop Policy'),
                  value: localQueue.stopPolicyDisplay,
                },
                {
                  name: t('Pending Workloads'),
                  value: localQueue.pendingWorkloads,
                },
                {
                  name: t('Admitted Workloads'),
                  value: localQueue.admittedWorkloads,
                },
                {
                  name: t('Reserving Workloads'),
                  value: localQueue.reservingWorkloads,
                },
                {
                  name: t('Status'),
                  value: localQueue.statusDisplay,
                },
              ]
            : []
        }
        extraSections={localQueue =>
          localQueue
            ? [
                getConditionsSection(localQueue),
                {
                  id: 'related-workloads',
                  section: (
                    <RelatedWorkloadsSection
                      namespace={localQueue.metadata.namespace}
                      localQueueName={localQueue.metadata.name}
                      cluster={localQueue.cluster}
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
