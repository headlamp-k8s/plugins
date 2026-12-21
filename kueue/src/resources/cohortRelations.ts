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

/** Minimal Cohort shape needed to derive parent-child relationships. */
export interface CohortRelationshipLike {
  cluster?: string;
  /** Desired Cohort state. */
  spec?: {
    /** Optional parent Cohort name. */
    parentName?: string;
  };
}

/** Minimal ClusterQueue shape needed to derive Cohort membership. */
export interface ClusterQueueCohortRelationshipLike {
  cluster?: string;
  /** Desired ClusterQueue state. */
  spec?: {
    /** Optional Cohort name this ClusterQueue belongs to. */
    cohortName?: string;
  };
}

/** Cohort names are unique within a cluster, not across selected clusters. */
export function cohortRelationshipKey(name: string, cluster?: string) {
  return JSON.stringify([cluster, name]);
}

/** Return Cohorts whose parentName points at the given Cohort. */
export function getChildCohorts<T extends CohortRelationshipLike>(
  cohorts: T[] | null | undefined,
  parentName?: string,
  cluster?: string
) {
  if (!parentName) {
    return [];
  }

  return (cohorts || []).filter(
    cohort => cohort.spec?.parentName === parentName && cohort.cluster === cluster
  );
}

/** Return ClusterQueues whose cohortName points at the given Cohort. */
export function getCohortClusterQueues<T extends ClusterQueueCohortRelationshipLike>(
  clusterQueues: T[] | null | undefined,
  cohortName?: string,
  cluster?: string
) {
  if (!cohortName) {
    return [];
  }

  return (clusterQueues || []).filter(
    clusterQueue => clusterQueue.spec?.cohortName === cohortName && clusterQueue.cluster === cluster
  );
}

/** Group Cohorts by parentName in one pass for list relationship counts. */
export function groupChildCohortsByParent<T extends CohortRelationshipLike>(
  cohorts: T[] | null | undefined
) {
  const cohortsByParent = new Map<string, T[]>();

  for (const cohort of cohorts || []) {
    const parentName = cohort.spec?.parentName;

    if (!parentName) {
      continue;
    }

    const key = cohortRelationshipKey(parentName, cohort.cluster);
    const siblings = cohortsByParent.get(key) || [];
    siblings.push(cohort);
    cohortsByParent.set(key, siblings);
  }

  return cohortsByParent;
}

/** Group ClusterQueues by cohortName in one pass for list relationship counts. */
export function groupClusterQueuesByCohort<T extends ClusterQueueCohortRelationshipLike>(
  clusterQueues: T[] | null | undefined
) {
  const clusterQueuesByCohort = new Map<string, T[]>();

  for (const clusterQueue of clusterQueues || []) {
    const cohortName = clusterQueue.spec?.cohortName;

    if (!cohortName) {
      continue;
    }

    const key = cohortRelationshipKey(cohortName, clusterQueue.cluster);
    const members = clusterQueuesByCohort.get(key) || [];
    members.push(clusterQueue);
    clusterQueuesByCohort.set(key, members);
  }

  return clusterQueuesByCohort;
}
