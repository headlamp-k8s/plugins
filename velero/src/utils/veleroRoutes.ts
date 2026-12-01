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

/** Route names registered with Headlamp for the Velero plugin. */
export const veleroRouteNames = {
  dashboard: 'velero-dashboard',
  schedulesList: 'velero-schedules-list',
  scheduleDetail: 'velero-schedule-detail',
  backupsList: 'velero-backups-list',
  backupDetail: 'velero-backup-detail',
  restoresList: 'velero-restores-list',
  restoreDetail: 'velero-restore-detail',
  bslList: 'velero-bsl-list',
  bslDetail: 'velero-bsl-detail',
  vslList: 'velero-vsl-list',
  vslDetail: 'velero-vsl-detail',
  backupRepositoriesList: 'velero-backuprepositories-list',
  backupRepositoryDetail: 'velero-backuprepository-detail',
} as const;

/** URL paths for Velero cluster-wide views (Phases 2–5). */
export const veleroRoutePaths = {
  dashboard: '/velero',
  schedulesList: '/velero/schedules',
  scheduleDetail: '/velero/schedules/:namespace/:name',
  backupsList: '/velero/backups',
  backupDetail: '/velero/backups/:namespace/:name',
  restoresList: '/velero/restores',
  restoreDetail: '/velero/restores/:namespace/:name',
  bslList: '/velero/backupstoragelocations',
  bslDetail: '/velero/backupstoragelocations/:namespace/:name',
  vslList: '/velero/volumesnapshotlocations',
  vslDetail: '/velero/volumesnapshotlocations/:namespace/:name',
  backupRepositoriesList: '/velero/backuprepositories',
  backupRepositoryDetail: '/velero/backuprepositories/:namespace/:name',
} as const;
