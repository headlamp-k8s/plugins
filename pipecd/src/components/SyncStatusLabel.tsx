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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import type { SyncStatus } from '../types/pipecd';

const STATUS_LEVELS: Record<SyncStatus, 'success' | 'warning' | 'error' | ''> = {
  UNKNOWN: '',
  SYNCED: 'success',
  DEPLOYING: 'warning',
  // PipeCD's console shows Out of Sync in red and Invalid Config in amber.
  OUT_OF_SYNC: 'error',
  INVALID_CONFIG: 'warning',
};

/** Display names for each sync status, shared by the label and the filter menu. */
export function useSyncStatusLabels(): Record<SyncStatus, string> {
  const { t } = useTranslation();
  return {
    UNKNOWN: t('Unknown'),
    SYNCED: t('Synced'),
    DEPLOYING: t('Deploying'),
    OUT_OF_SYNC: t('Out of Sync'),
    INVALID_CONFIG: t('Invalid Config'),
  };
}

interface SyncStatusLabelProps {
  status: SyncStatus | undefined;
}

export function SyncStatusLabel({ status }: SyncStatusLabelProps): JSX.Element {
  const labels = useSyncStatusLabels();
  const resolved: SyncStatus = status ?? 'UNKNOWN';
  return <StatusLabel status={STATUS_LEVELS[resolved]}>{labels[resolved]}</StatusLabel>;
}
