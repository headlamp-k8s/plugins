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
import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import { TrainingRuntimeClass } from '../../resources/trainingRuntime';
import { SectionPage } from '../common/SectionPage';
import { getRuntimeFamily, getSchedulingSummary } from './trainerUtils';

/**
 * Lists namespace-scoped TrainingRuntime resources.
 */
export function TrainingRuntimesList() {
  const { t } = useTranslation();

  return (
    <SectionPage
      title={t('TrainingRuntimes')}
      apiPath="/apis/trainer.kubeflow.org/v1alpha1/trainingruntimes"
    >
      <ResourceListView
        title={t('TrainingRuntimes')}
        resourceClass={TrainingRuntimeClass}
        columns={[
          'name',
          'namespace',
          {
            id: 'scope',
            label: t('Scope'),
            getValue: () => t('Namespace'),
            render: () => t('Namespace'),
          },
          {
            id: 'framework',
            label: t('Framework'),
            getValue: (item: TrainingRuntimeClass) => getRuntimeFamily(item),
            render: (item: TrainingRuntimeClass) => getRuntimeFamily(item),
          },
          {
            id: 'defaultNodes',
            label: t('Default Nodes'),
            getValue: (item: TrainingRuntimeClass) => `${item.defaultNumNodes ?? '-'}`,
            render: (item: TrainingRuntimeClass) => item.defaultNumNodes ?? '-',
          },
          {
            id: 'mlPolicy',
            label: t('ML Policy'),
            getValue: (item: TrainingRuntimeClass) => getRuntimeFamily(item),
            render: (item: TrainingRuntimeClass) => getRuntimeFamily(item),
          },
          {
            id: 'scheduling',
            label: t('Scheduling'),
            getValue: (item: TrainingRuntimeClass) => getSchedulingSummary(item, t),
            render: (item: TrainingRuntimeClass) => getSchedulingSummary(item, t),
          },
          'age',
        ]}
      />
    </SectionPage>
  );
}
