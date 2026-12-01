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
import { HoverInfoLabel, ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import cronstrue from 'cronstrue/i18n';
import React from 'react';
import { ScheduledSparkApplicationClass } from '../../resources/sparkApplication';
import { ScheduledSparkApplicationStatusBadge } from '../common/ScheduledSparkApplicationStatusBadge';
import { SectionPage } from '../common/SectionPage';

/**
 * List view for ScheduledSparkApplications.
 * Displays a table of scheduled spark jobs with human-readable cron schedules.
 */
export function ScheduledSparkApplicationsList() {
  const { t, i18n } = useTranslation();

  return (
    <SectionPage
      title={t('Scheduled Spark Applications')}
      apiPath="/apis/sparkoperator.k8s.io/v1beta2"
    >
      <ResourceListView
        title={t('Scheduled Spark Applications')}
        resourceClass={ScheduledSparkApplicationClass}
        columns={[
          'name',
          'namespace',
          {
            id: 'schedule',
            label: t('Schedule'),
            getValue: (item: ScheduledSparkApplicationClass) => item.schedule || '-',
            render: (item: ScheduledSparkApplicationClass) => {
              const schedule = item.schedule;
              if (!schedule) return '-';
              let described = '';
              try {
                described = cronstrue.toString(schedule, { locale: i18n.language });
              } catch (e) {
                console.debug(`Could not describe cron "${schedule}":`, e);
              }
              return <HoverInfoLabel label={schedule} hoverInfo={described} />;
            },
          },
          {
            id: 'concurrency',
            label: t('Concurrency'),
            getValue: (item: ScheduledSparkApplicationClass) => item.concurrencyPolicy || '-',
          },
          {
            id: 'template-type',
            label: t('Template Type'),
            getValue: (item: ScheduledSparkApplicationClass) => item.template.type || '-',
          },
          {
            id: 'last-run',
            label: t('Last Run'),
            getValue: (item: ScheduledSparkApplicationClass) =>
              item.lastRunName || item.lastRun || '-',
          },
          {
            id: 'next-run',
            label: t('Next Run'),
            getValue: (item: ScheduledSparkApplicationClass) => item.nextRun || '-',
          },
          {
            id: 'status',
            label: t('Status'),
            getValue: (item: ScheduledSparkApplicationClass) =>
              item.scheduleState || (item.suspend ? t('Suspended') : t('Scheduled')),
            render: (item: ScheduledSparkApplicationClass) => (
              <ScheduledSparkApplicationStatusBadge scheduledSparkApplication={item} />
            ),
          },
          'age',
        ]}
      />
    </SectionPage>
  );
}
