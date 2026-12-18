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

import { getCluster } from '@kinvolk/headlamp-plugin/lib/Utils';
import { useMemo } from 'react';
import {
  getVeleroNamespaceListOptions,
  useVeleroNamespace,
  useVeleroNamespaceRequests,
} from '../config';
import {
  type BackupCoverageInput,
  buildLatestBackupBySchedule,
  getCoveringSchedules,
  getSchedulesForNamespace,
  type ScheduleCoverageInput,
  type ScheduleCoverageResult,
  type WorkloadTarget,
} from '../coverage';
import { VeleroBackup, VeleroSchedule } from '../resources/velero';
import { buildScheduleBackupLabelSelector } from '../utils/backupQuery';

function toScheduleInput(schedule: VeleroSchedule): ScheduleCoverageInput {
  return {
    name: schedule.metadata.name,
    cluster: schedule.cluster,
    cronSchedule: schedule.cronSchedule,
    paused: schedule.paused,
    phase: schedule.phase,
    template: schedule.template,
    creationTimestamp: schedule.metadata.creationTimestamp,
    lastBackupTime: schedule.lastBackupTime,
    lastSkippedTime: schedule.lastSkippedTime,
  };
}

function toBackupInput(backup: VeleroBackup): BackupCoverageInput {
  return {
    name: backup.metadata.name,
    namespace: backup.getNamespace(),
    cluster: backup.cluster,
    scheduleName: backup.scheduleName,
    phase: backup.phase,
    startTimestamp: backup.startTimestamp,
    completionTimestamp: backup.completionTimestamp,
    creationTimestamp: backup.metadata.creationTimestamp,
  };
}

/** Velero schedules and backups loaded from the cluster, plus coverage helpers. */
export interface VeleroDataState {
  /** True while Schedule or Backup lists are still loading. */
  loading: boolean;
  /** Set when either list request fails (for example missing RBAC). */
  error: Error | null;
  schedules: ScheduleCoverageInput[];
  /** Latest backup per schedule (not the full Backup list). */
  backups: BackupCoverageInput[];
  /**
   * O(1) lookup of latest Backup by {@link scheduleBackupLookupKey}
   * (cluster + schedule name).
   */
  latestBackupBySchedule: Map<string, BackupCoverageInput>;
  /** Schedules whose template covers the workload, with last-backup metadata. */
  getCoverageForWorkload: (target: WorkloadTarget) => ScheduleCoverageResult[];
  /**
   * Schedules whose template targets the namespace (namespace filters only), from
   * `cluster` when it is given.
   */
  getSchedulesForNamespace: (namespace: string, cluster?: string) => ScheduleCoverageResult[];
}

/**
 * Loads Velero Schedule CRs and schedule-scoped Backup CRs from the configured
 * Velero namespace, and exposes helpers to compute coverage for workloads and
 * namespaces.
 *
 * Pass `namespaceOverride` (e.g. Schedule detail route namespace) so related
 * Backup lookups use the same scope as the resource being viewed.
 *
 * Pass `clusterOverride` to list only from that cluster, so multi-cluster
 * selection cannot mix another cluster's Schedules or Backup history into a
 * details page or coverage panel. With a `namespaceOverride` but no
 * `clusterOverride`, lists are pinned to the current Headlamp cluster.
 *
 * Backups are fetched with a `velero.io/schedule-name` labelSelector (excludes
 * manual Backups). Results are reduced client-side to the latest Backup per
 * (cluster, schedule) for coverage panels. Long TTLs can still return large
 * histories for those schedules. The cluster-wide Backups page uses
 * ResourceListView / VeleroBackup.useList separately for the full table.
 */
export function useVeleroData(
  namespaceOverride?: string,
  clusterOverride?: string
): VeleroDataState {
  const configuredNamespace = useVeleroNamespace();
  const namespaceRequests = useVeleroNamespaceRequests();
  const veleroNamespace = namespaceOverride || configuredNamespace;
  // A given cluster always pins the lists. Detail pages that only pass namespaceOverride
  // are pinned to the page's cluster as well.
  const detailCluster =
    clusterOverride || (namespaceOverride ? getCluster() || undefined : undefined);
  const listOpts = detailCluster
    ? { namespace: veleroNamespace, cluster: detailCluster }
    : getVeleroNamespaceListOptions(namespaceRequests);

  const [schedules, schedulesError] = VeleroSchedule.useList(listOpts);

  const scheduleNames = useMemo(
    () => (schedules ?? []).map(schedule => schedule.metadata.name).filter(Boolean),
    [schedules]
  );
  const backupLabelSelector = useMemo(
    () => buildScheduleBackupLabelSelector(scheduleNames),
    [scheduleNames]
  );

  const [backups, backupsError] = VeleroBackup.useList({
    ...listOpts,
    labelSelector: backupLabelSelector,
  });

  const scheduleInputs = useMemo(() => (schedules ?? []).map(toScheduleInput), [schedules]);

  // One pass over Backup history → latest per (cluster, schedule).
  const latestBackupBySchedule = useMemo(
    () => buildLatestBackupBySchedule((backups ?? []).map(toBackupInput)),
    [backups]
  );

  const backupInputs = useMemo(
    () => Array.from(latestBackupBySchedule.values()),
    [latestBackupBySchedule]
  );

  const error = schedulesError ?? backupsError ?? null;
  const loading = !error && (schedules === null || backups === null);

  const getCoverageForWorkload = useMemo(
    () => (target: WorkloadTarget) => getCoveringSchedules(scheduleInputs, backupInputs, target),
    [scheduleInputs, backupInputs]
  );

  const getSchedulesForNamespaceFn = useMemo(
    () => (namespace: string, cluster?: string) =>
      getSchedulesForNamespace(scheduleInputs, backupInputs, namespace, cluster),
    [scheduleInputs, backupInputs]
  );

  return {
    loading,
    error,
    schedules: scheduleInputs,
    backups: backupInputs,
    latestBackupBySchedule,
    getCoverageForWorkload,
    getSchedulesForNamespace: getSchedulesForNamespaceFn,
  };
}
