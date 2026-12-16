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

import { Icon } from '@iconify/react';
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import { TrainJobClass } from '../../resources/trainJob';
import { launchTrainJobLogs } from '../common/KubeflowLogsViewer';
import { SectionPage } from '../common/SectionPage';
import { formatPercent, formatRuntimeRef } from './trainerUtils';
import { TrainJobStatusBadge } from './TrainJobStatusBadge';

/**
 * Lists Kubeflow TrainJobs with runtime, progress, and suspend-state columns.
 */
export function TrainJobsList() {
  const { t } = useTranslation();

  return (
    <SectionPage title={t('TrainJobs')} apiPath="/apis/trainer.kubeflow.org/v1alpha1/trainjobs">
      <ResourceListView
        title={t('TrainJobs')}
        resourceClass={TrainJobClass}
        enableRowActions
        actions={[
          {
            id: 'kubeflow.trainjob-logs',
            action: ({ item, closeMenu }: { item: TrainJobClass; closeMenu: () => void }) => (
              <MenuItem
                onClick={() => {
                  closeMenu();
                  launchTrainJobLogs({
                    jobName: item.metadata.name,
                    namespace: item.metadata.namespace,
                    cluster: item.cluster,
                  });
                }}
              >
                <ListItemIcon>
                  <Icon icon="mdi:text-box-outline" width={20} />
                </ListItemIcon>
                <ListItemText>{t('View Primary Pod Logs')}</ListItemText>
              </MenuItem>
            ),
          },
        ]}
        columns={[
          'name',
          'namespace',
          {
            id: 'runtimeRef',
            label: t('Runtime Ref'),
            getValue: (item: TrainJobClass) => formatRuntimeRef(item, t),
            render: (item: TrainJobClass) => formatRuntimeRef(item, t),
          },
          {
            id: 'status',
            label: t('Phase / Conditions'),
            getValue: (item: TrainJobClass) => item.phase || t('Pending'),
            render: (item: TrainJobClass) => <TrainJobStatusBadge job={item} />,
          },
          {
            id: 'progress',
            label: t('Progress'),
            getValue: (item: TrainJobClass) => item.progress || '-',
            render: (item: TrainJobClass) => formatPercent(item.progress),
          },
          {
            id: 'suspend',
            label: t('Suspended'),
            getValue: (item: TrainJobClass) => (item.suspended ? t('Yes') : t('No')),
            render: (item: TrainJobClass) => (item.suspended ? t('Yes') : t('No')),
          },
          {
            id: 'managedBy',
            label: t('Managed By'),
            getValue: (item: TrainJobClass) => item.managedBy || '-',
            render: (item: TrainJobClass) => item.managedBy || '-',
          },
          {
            id: 'jobs',
            label: t('Child Jobs'),
            getValue: (item: TrainJobClass) => `${item.jobsStatus.length}`,
            render: (item: TrainJobClass) =>
              item.jobsStatus.length > 0
                ? item.jobsStatus
                    .map(
                      status =>
                        `${status.name || t('job')}:${status.ready ?? 0}/${status.active ?? 0}`
                    )
                    .join(', ')
                : '-',
          },
          'age',
        ]}
      />
    </SectionPage>
  );
}
