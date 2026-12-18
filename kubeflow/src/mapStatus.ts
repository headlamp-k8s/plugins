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

import type { StatusLabelProps } from '@kinvolk/headlamp-plugin/lib/components/common';
import { getKatibConditionStatus } from './components/common/katibUtils';
import { getNotebookStatus, getProfileStatus } from './components/common/notebookUtils';
import { getPipelineResourceStatus } from './components/common/pipelineUtils';
import { getSparkApplicationStatus } from './components/common/sparkUtils';
import type { TrainJobClass } from './resources/trainJob';

export type GraphNodeStatus = 'error' | 'success' | 'warning';

function toMapNodeStatus(status?: StatusLabelProps['status']): GraphNodeStatus | undefined {
  if (status === 'success' || status === 'error' || status === 'warning') {
    return status;
  }
  return undefined;
}

/**
 * The TrainJob badge helper uses the warning color for running and completed
 * jobs too, so read the Kubeflow Trainer conditions here. Otherwise healthy jobs
 * would show up in the Map's "Error or Warning" filter.
 */
function getTrainJobMapStatus(job: TrainJobClass): GraphNodeStatus | undefined {
  const isTrue = (type: string) =>
    job.conditions.some(condition => condition.type === type && condition.status === 'True');

  if (isTrue('Failed')) {
    return 'error';
  }
  if (isTrue('Complete')) {
    return 'success';
  }
  if (job.suspended || isTrue('Suspended')) {
    return 'warning';
  }
  return undefined;
}

/**
 * Derives a Headlamp Map node health status for a Kubeflow resource, using the
 * status helpers of the Kubeflow list and detail views where they fit.
 */
export function deriveKubeflowMapStatus(kind: string, item: any): GraphNodeStatus | undefined {
  if (!item) {
    return undefined;
  }

  const raw = item.jsonData ?? item;

  switch (kind) {
    case 'Notebook':
      return toMapNodeStatus(getNotebookStatus(raw).status);
    case 'Profile':
      return toMapNodeStatus(getProfileStatus(raw).status);
    case 'Experiment': {
      const conditions = raw?.status?.conditions;
      const fallbackCondition =
        Array.isArray(conditions) && conditions.length > 0
          ? conditions[conditions.length - 1]
          : null;
      const condition = item.latestCondition ?? fallbackCondition;
      return toMapNodeStatus(getKatibConditionStatus(condition).status);
    }
    case 'Pipeline':
      return toMapNodeStatus(getPipelineResourceStatus(raw).status);
    case 'SparkApplication':
      return toMapNodeStatus(getSparkApplicationStatus(raw).status);
    case 'TrainJob':
      return getTrainJobMapStatus(item);
    default:
      return undefined;
  }
}
