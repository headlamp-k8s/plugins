/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { createContext, useContext } from 'react';

/** The cluster of the resource whose charts are shown. */
export const MetricsClusterContext = createContext<string | undefined>(undefined);

/**
 * Returns the cluster whose Prometheus settings and metrics to use.
 *
 * With several clusters selected, `useCluster` returns the first one in the URL. That can be
 * another cluster than the one of a resource opened in the side panel.
 *
 * @returns The cluster of the resource, or the current cluster when there is no resource.
 */
export function useMetricsCluster(): string {
  const currentCluster = K8s.useCluster();
  return useContext(MetricsClusterContext) || currentCluster || '';
}
