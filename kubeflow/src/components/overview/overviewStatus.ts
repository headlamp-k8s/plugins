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

import type { SparkApplication } from '../../resources/sparkApplication';
import { getSparkApplicationStatus } from '../common/sparkUtils';

/**
 * Shared workload types used by the Kubeflow overview components.
 */
export interface OverviewWorkloadCondition {
  type?: string;
  status?: string;
}

/**
 * Minimal workload shape needed to render the overview tables.
 */
export interface OverviewWorkloadResource {
  metadata?: {
    name?: string;
    namespace?: string;
  };
  status?: {
    conditions?: OverviewWorkloadCondition[];
    phase?: string;
    /** Set by the Spark operator, which reports no conditions and no phase. */
    applicationState?: { state?: string };
    /** Child Job counts of a TrainJob. */
    jobsStatus?: Array<{ ready?: number }>;
  };
}

/**
 * Returns a human-readable workload status for the overview dashboard.
 */
export function getStatus(resource: OverviewWorkloadResource): string {
  const conditions = resource.status?.conditions ?? [];

  if (resource.status?.applicationState) {
    return getSparkApplicationStatus(resource as SparkApplication).label;
  }

  const failedCondition = conditions.find(condition => {
    return condition.type === 'Failed' && condition.status === 'True';
  });
  if (failedCondition) {
    return 'Failed';
  }

  const runningCondition = conditions.find(condition => {
    return (
      (condition.type === 'Running' || condition.type === 'Ready') && condition.status === 'True'
    );
  });
  if (runningCondition) {
    return 'Running';
  }

  if (resource.status?.phase) {
    return resource.status.phase;
  }

  const latestCondition = conditions[conditions.length - 1];
  if (latestCondition?.status === 'True' && latestCondition.type) {
    return latestCondition.type;
  }

  // Kubeflow Trainer has no Running condition, only Suspended, Complete and Failed.
  if (resource.status?.jobsStatus?.some(job => (job.ready ?? 0) > 0)) {
    return 'Running';
  }

  return conditions.length === 0 ? 'Unknown' : 'Pending';
}
