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

import { TrainJobClass } from '../../resources/trainJob';
import { KubeflowStatusBadge } from '../common/KubeflowStatusBadge';
import { getTrainJobStatusInfo } from './trainerUtils';

/**
 * Renders the shared Trainer status badge for a TrainJob.
 */
export function TrainJobStatusBadge({ job }: { job: TrainJobClass }) {
  return <KubeflowStatusBadge statusInfo={getTrainJobStatusInfo(job)} />;
}
