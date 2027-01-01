/**
 * Copyright 2025 The Headlamp Authors.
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
  Link as HeadlampLink,
  ResourceListView,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { ListItemIcon, ListItemText, MenuItem } from '@mui/material';
import { PipelineRunClass } from '../../resources/pipelineRun';
import { launchPipelineRunLogs } from '../common/KubeflowLogsViewer';
import { PipelineStatusBadge } from '../common/PipelineStatusBadge';
import {
  getPipelineDetailsPath,
  getPipelineExperimentDetailsPath,
  getPipelineResourceStatus,
  getPipelineRunDetailsPath,
  getPipelineRunDurationLabel,
  getPipelineRunRoot,
  getPipelineVersionDetailsPath,
} from '../common/pipelineUtils';
import { SectionPage } from '../common/SectionPage';

/**
 * Lists Kubeflow Run resources available on the cluster.
 */
export function PipelineRunsList() {
  const { t } = useTranslation();

  return (
    <SectionPage title={t('Pipeline Runs')} apiPath="/apis/pipelines.kubeflow.org/v2beta1/runs">
      <ResourceListView
        title={t('Pipeline Runs')}
        resourceClass={PipelineRunClass}
        enableRowActions
        actions={[
          {
            id: 'kubeflow.run-logs',
            action: ({ item, closeMenu }: { item: PipelineRunClass; closeMenu: () => void }) => {
              return (
                <MenuItem
                  onClick={() => {
                    closeMenu();
                    launchPipelineRunLogs({
                      runName: item.metadata.name,
                      namespace: item.metadata.namespace,
                      cluster: item.cluster,
                    });
                  }}
                >
                  <ListItemIcon>
                    <Icon icon="mdi:text-box-outline" width={20} />
                  </ListItemIcon>
                  <ListItemText>{t('View Latest Pod Logs')}</ListItemText>
                </MenuItem>
              );
            },
          },
        ]}
        columns={[
          {
            id: 'name',
            label: t('Name'),
            getValue: (item: PipelineRunClass) => item.metadata.name,
            render: (item: PipelineRunClass) => (
              <HeadlampLink
                routeName={getPipelineRunDetailsPath()}
                params={{ namespace: item.metadata.namespace, name: item.metadata.name }}
                activeCluster={item.cluster}
              >
                {item.metadata.name}
              </HeadlampLink>
            ),
          },
          'namespace',
          {
            id: 'display-name',
            label: t('Display Name'),
            getValue: (item: PipelineRunClass) => item.displayName || '-',
          },
          {
            id: 'pipeline',
            label: t('Pipeline'),
            getValue: (item: PipelineRunClass) => item.pipelineName || '-',
            render: (item: PipelineRunClass) =>
              item.pipelineName ? (
                <HeadlampLink
                  routeName={getPipelineDetailsPath()}
                  params={{ namespace: item.metadata.namespace, name: item.pipelineName }}
                  activeCluster={item.cluster}
                >
                  {item.pipelineName}
                </HeadlampLink>
              ) : (
                '-'
              ),
          },
          {
            id: 'pipeline-version',
            label: t('Pipeline Version'),
            getValue: (item: PipelineRunClass) => item.pipelineVersionName || '-',
            render: (item: PipelineRunClass) =>
              item.pipelineVersionName ? (
                <HeadlampLink
                  routeName={getPipelineVersionDetailsPath()}
                  params={{ namespace: item.metadata.namespace, name: item.pipelineVersionName }}
                  activeCluster={item.cluster}
                >
                  {item.pipelineVersionName}
                </HeadlampLink>
              ) : (
                '-'
              ),
          },
          {
            id: 'experiment',
            label: t('Experiment'),
            getValue: (item: PipelineRunClass) => item.experimentName || '-',
            render: (item: PipelineRunClass) =>
              item.experimentName ? (
                <HeadlampLink
                  routeName={getPipelineExperimentDetailsPath()}
                  params={{ namespace: item.metadata.namespace, name: item.experimentName }}
                  activeCluster={item.cluster}
                >
                  {item.experimentName}
                </HeadlampLink>
              ) : (
                '-'
              ),
          },
          {
            id: 'duration',
            label: t('Duration'),
            getValue: (item: PipelineRunClass) => getPipelineRunDurationLabel(item),
          },
          {
            id: 'pipeline-root',
            label: t('Pipeline Root'),
            getValue: (item: PipelineRunClass) => getPipelineRunRoot(item) || '-',
          },
          {
            id: 'status',
            label: t('Status'),
            getValue: (item: PipelineRunClass) => getPipelineResourceStatus(item).label,
            render: (item: PipelineRunClass) => <PipelineStatusBadge resource={item} />,
          },
          'age',
        ]}
      />
    </SectionPage>
  );
}
