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

/**
 * useAuthzPolicies — fetches and slices the authorization policy list from
 * the Kmesh workload config dump endpoint.
 *
 * Returns 400 (error state) if the daemon is in kernel-native mode —
 * the component shows a graceful fallback in that case.
 *
 * @example
 * ```tsx
 * const { status, data: policies } = useAuthzPolicies('kmesh-system', readyPod?.name ?? null);
 * ```
 */

import { useWorkloadConfigDump } from '../../hooks/useDaemonRequest';
import type { DaemonAuthorizationPolicy, DaemonRequestState } from '../../types/daemonApi';

export function useAuthzPolicies(
  namespace: string,
  podName: string | null
): DaemonRequestState<DaemonAuthorizationPolicy[]> {
  const raw = useWorkloadConfigDump(namespace, podName);

  return {
    status: raw.status,
    error: raw.error,
    data: raw.status === 'success' ? raw.data?.policies ?? [] : null,
  };
}
