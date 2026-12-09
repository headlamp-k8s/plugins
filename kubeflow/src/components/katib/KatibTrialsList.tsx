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
import {
  DateLabel,
  Link as HeadlampLink,
  ResourceListView,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { ListItemIcon, ListItemText, MenuItem } from '@mui/material';
import { KatibTrialClass } from '../../resources/katibTrial';
import { getKatibConditionStatus } from '../common/katibUtils';
import { launchKatibTrialLogs } from '../common/KubeflowLogsViewer';
import { KubeflowStatusBadge } from '../common/KubeflowStatusBadge';
import { SectionPage } from '../common/SectionPage';

/**
 * Renders the Katib Trial list view with core trial status and metrics columns.
 */
export function KatibTrialsList() {
  const { t } = useTranslation();

  return (
    <SectionPage title={t('Katib Trials')} apiPath="/apis/kubeflow.org/v1beta1/trials">
      <ResourceListView
        title={t('Katib Trials')}
        resourceClass={KatibTrialClass}
        enableRowActions
        actions={[
          {
            id: 'kubeflow.katib-trial-logs',
            action: ({ item, closeMenu }: { item: KatibTrialClass; closeMenu: () => void }) => (
              <MenuItem
                onClick={() => {
                  closeMenu();
                  launchKatibTrialLogs({
                    trialName: item.metadata.name,
                    namespace: item.metadata.namespace,
                    cluster: item.cluster,
                  });
                }}
              >
                <ListItemIcon>
                  <Icon icon="mdi:text-box-outline" width={20} />
                </ListItemIcon>
                <ListItemText>{t('View Worker Logs')}</ListItemText>
              </MenuItem>
            ),
          },
        ]}
        columns={[
          {
            id: 'name',
            label: t('Name'),
            getValue: (item: KatibTrialClass) => item.metadata.name,
            render: (item: KatibTrialClass) => (
              <HeadlampLink
                routeName="kubeflow-katib-trials-detail"
                params={{ namespace: item.metadata.namespace, name: item.metadata.name }}
                activeCluster={item.cluster}
              >
                {item.metadata.name}
              </HeadlampLink>
            ),
          },
          'namespace',
          {
            id: 'experiment',
            label: t('Experiment'),
            getValue: (item: KatibTrialClass) => item.ownerExperiment || '-',
            render: (item: KatibTrialClass) =>
              item.ownerExperiment ? (
                <HeadlampLink
                  routeName="kubeflow-katib-experiments-detail"
                  params={{ namespace: item.metadata.namespace, name: item.ownerExperiment }}
                  activeCluster={item.cluster}
                >
                  {item.ownerExperiment}
                </HeadlampLink>
              ) : (
                '-'
              ),
          },
          {
            id: 'status',
            label: t('Status'),
            getValue: (item: KatibTrialClass) =>
              getKatibConditionStatus(item.latestCondition).label,
            render: (item: KatibTrialClass) => (
              <KubeflowStatusBadge statusInfo={getKatibConditionStatus(item.latestCondition)} />
            ),
          },
          {
            id: 'metric',
            label: t('Metric Result'),
            getValue: (item: KatibTrialClass) => item.objectiveMetricValue || '-',
          },
          {
            id: 'start-time',
            label: t('Start Time'),
            getValue: (item: KatibTrialClass) => item.startTime || '-',
            render: (item: KatibTrialClass) => <DateLabel date={item.startTime} />,
          },
          {
            id: 'end-time',
            label: t('End Time'),
            getValue: (item: KatibTrialClass) => item.completionTime || '-',
            render: (item: KatibTrialClass) => <DateLabel date={item.completionTime} />,
          },
          {
            id: 'reason',
            label: t('Reason'),
            getValue: (item: KatibTrialClass) => item.failureReason || '-',
          },
          'age',
        ]}
      />
    </SectionPage>
  );
}
