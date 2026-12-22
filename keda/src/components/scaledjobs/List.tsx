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
import { ScaledJob } from '../../resources/scaledjob';
import { KedaInstallCheck } from '../common/CommonComponents';

export function ScaledJobsList() {
  const { t } = useTranslation();

  return (
    <KedaInstallCheck>
      <ResourceListView
        title={t('Scaled Jobs')}
        resourceClass={ScaledJob}
        columns={[
          'name',
          'namespace',
          {
            id: 'min-replica-count',
            label: t('Minimum'),
            getValue: item => item.minReplicaCount,
          },
          {
            id: 'max-replica-count',
            label: t('Maximum'),
            getValue: item => item.maxReplicaCount,
          },
          {
            id: 'ready-status',
            label: t('Ready'),
            getValue: item => `${item.readyStatus ?? '-'}`,
          },
          {
            id: 'active-status',
            label: t('Active'),
            getValue: item => `${item.activeStatus ?? '-'}`,
          },
          {
            id: 'paused-status',
            label: t('Paused'),
            getValue: item => `${item.pausedStatus ?? '-'}`,
          },
          {
            id: 'triggers',
            label: t('Triggers'),
            getValue: item =>
              Array.isArray(item?.spec?.triggers)
                ? item.spec.triggers.map(trigger => trigger.type).join(',')
                : '-',
          },
          'age',
        ]}
      />
    </KedaInstallCheck>
  );
}
