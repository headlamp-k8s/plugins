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

import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { useMemo } from 'react';
import { ClusterQueue } from '../../resources/clusterQueue';
import { Cohort } from '../../resources/cohort';
import { renderRelatedCount } from '../../resources/cohortFormatters';
import {
  cohortRelationshipKey,
  groupChildCohortsByParent,
  groupClusterQueuesByCohort,
} from '../../resources/cohortRelations';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import { renderParentCohortLink } from '../common/KueueResourceLinks';

export default function CohortList() {
  const [clusterQueues, clusterQueuesError] = ClusterQueue.useList();
  const [cohorts, cohortsError] = Cohort.useList();

  const clusterQueuesByCohort = useMemo(
    () => groupClusterQueuesByCohort(clusterQueues),
    [clusterQueues]
  );
  const childCohortsByCohort = useMemo(() => groupChildCohortsByParent(cohorts), [cohorts]);
  const getClusterQueueCount = (cohort: Cohort) => {
    if (clusterQueuesError) {
      return 'Unavailable';
    }

    if (!clusterQueues) {
      return 'Loading';
    }

    return renderRelatedCount(
      clusterQueuesByCohort.get(cohortRelationshipKey(cohort.metadata.name, cohort.cluster))
    );
  };
  const getChildCohortCount = (cohort: Cohort) => {
    if (cohortsError) {
      return 'Unavailable';
    }

    if (!cohorts) {
      return 'Loading';
    }

    return renderRelatedCount(
      childCohortsByCohort.get(cohortRelationshipKey(cohort.metadata.name, cohort.cluster))
    );
  };

  return (
    <KueueAdminResourceAccess resourceClass={Cohort} resourceLabel="Cohorts" verb="list">
      <ResourceListView
        title="Kueue Cohorts"
        resourceClass={Cohort}
        columns={[
          'name',
          {
            id: 'parentCohort',
            label: 'Parent Cohort',
            getValue: (cohort: Cohort) => cohort.parentNameDisplay,
            render: (cohort: Cohort) =>
              renderParentCohortLink(cohort.spec.parentName, cohort.cluster),
          },
          {
            id: 'clusterQueues',
            label: 'ClusterQueues',
            getValue: (cohort: Cohort) => getClusterQueueCount(cohort),
          },
          {
            id: 'childCohorts',
            label: 'Child Cohorts',
            getValue: (cohort: Cohort) => getChildCohortCount(cohort),
          },
          {
            id: 'resourceGroups',
            label: 'Resource Groups',
            getValue: (cohort: Cohort) => cohort.resourceGroupsDisplay,
          },
          {
            id: 'resourceFlavors',
            label: 'Resource Flavors',
            getValue: (cohort: Cohort) => cohort.referencedFlavorNamesDisplay,
          },
          {
            id: 'fairSharingWeight',
            label: 'Fair Sharing Weight',
            getValue: (cohort: Cohort) => cohort.fairSharingWeight,
          },
          {
            id: 'weightedShare',
            label: 'Weighted Share',
            getValue: (cohort: Cohort) => cohort.weightedShare,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
