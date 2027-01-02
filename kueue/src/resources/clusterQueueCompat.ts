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

/** Minimal ClusterQueue spec shape needed to resolve its Cohort across API versions. */
export interface ClusterQueueCohortSpecLike {
  /** Cohort name in kueue.x-k8s.io/v1beta2. */
  cohortName?: string;
  /** Cohort name in kueue.x-k8s.io/v1beta1, replaced by cohortName in v1beta2. */
  cohort?: string;
}

/**
 * Return the Cohort a ClusterQueue belongs to.
 * v1beta1 names it spec.cohort while v1beta2 names it spec.cohortName.
 * Empty values are treated as unset, so an empty cohortName falls through to cohort.
 */
export function getCohortName(spec: ClusterQueueCohortSpecLike = {}): string | undefined {
  return spec.cohortName || spec.cohort || undefined;
}
