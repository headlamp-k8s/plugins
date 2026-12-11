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
import { Link, ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import { ScaledObject } from '../../resources/scaledobject';
import { KedaInstallCheck } from '../common/CommonComponents';

export function ScaledObjectsList() {
  const { t } = useTranslation();

  return (
    <KedaInstallCheck>
      <ResourceListView
        title={t('Scaled Objects')}
        resourceClass={ScaledObject}
        columns={[
          'name',
          'namespace',
          {
            id: 'scale-target',
            label: t('Scale Target'),
            getValue: null,
            render: item => (
              <Link
                routeName={item.scaleTargetKind}
                params={{ name: item.scaleTargetName, namespace: item.metadata.namespace }}
                activeCluster={item.cluster}
              >
                {item.scaleTargetKind}/{item.scaleTargetName}
              </Link>
            ),
          },
          {
            id: 'replica-count',
            label: t('Replica Range'),
            getValue: item => `${item.minReplicaCount}-${item.maxReplicaCount}`,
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
            id: 'fallback-status',
            label: t('Fallback'),
            getValue: item => `${item.fallbackStatus ?? '-'}`,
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
