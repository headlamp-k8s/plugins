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

/** Maps a Velero Backup or Restore phase to a Headlamp StatusLabel tone. */
export function getBackupStatusColor(phase: string): string {
  switch (phase) {
    case 'Completed':
    case 'Active':
      return 'success';
    case 'Failed':
    case 'PartiallyFailed':
    case 'FailedValidation':
    case 'WaitingForPluginOperationsPartiallyFailed':
    case 'FinalizingPartiallyFailed':
      return 'error';
    case 'InProgress':
    case 'New':
    case 'Deleting':
    case 'Paused':
    case 'Queued':
    case 'ReadyToStart':
    case 'WaitingForPluginOperations':
    case 'Finalizing':
      return 'warning';
    default:
      return '';
  }
}

/**
 * Maps a data mover phase (DataUpload, DataDownload, PodVolumeBackup,
 * PodVolumeRestore) to a Headlamp StatusLabel tone. These share the phases
 * New, Accepted, Prepared, InProgress, Canceling, Canceled, Completed and Failed.
 */
export function getDataMovementStatusColor(phase: string): string {
  switch (phase) {
    case 'Accepted':
    case 'Prepared':
    case 'Canceling':
      return 'warning';
    case 'Canceled':
      return 'error';
    default:
      return getBackupStatusColor(phase);
  }
}

/** Alias for Restore phases (same Velero phase vocabulary as Backup). */
export const getRestoreStatusColor = getBackupStatusColor;

/** StatusLabel tone for BSL / VSL / BackupRepository phases. */
export function getStorageStatusColor(phase: string): string {
  switch (phase) {
    case 'Available':
    case 'Ready':
    case 'Completed':
      return 'success';
    case 'Unavailable':
    case 'Failed':
    case 'NotReady':
      return 'error';
    case 'New':
    case 'InProgress':
      return 'warning';
    case 'Unknown':
    default:
      return getBackupStatusColor(phase);
  }
}

/** StatusLabel tone for Schedule statusDisplay (Active / New / Paused / FailedValidation). */
export function getScheduleStatusColor(status: string): string {
  switch (status) {
    case 'Active':
    case 'Enabled':
      return 'success';
    case 'FailedValidation':
      return 'error';
    case 'Paused':
    case 'New':
      return 'warning';
    case 'Unknown':
    default:
      return getBackupStatusColor(status);
  }
}
