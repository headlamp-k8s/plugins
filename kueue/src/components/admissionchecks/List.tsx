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
import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { AdmissionCheck } from '../../resources/admissionCheck';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function AdmissionCheckList() {
  const { t } = useTranslation();

  return (
    <KueueAdminResourceAccess
      resourceClass={AdmissionCheck}
      resourceLabel={t('AdmissionChecks')}
      verb="list"
    >
      <ResourceListView
        title={t('Kueue AdmissionChecks')}
        resourceClass={AdmissionCheck}
        columns={[
          'name',
          {
            id: 'controllerName',
            label: t('Controller'),
            getValue: (admissionCheck: AdmissionCheck) => admissionCheck.controllerName,
          },
          {
            id: 'parameters',
            label: t('Parameters'),
            getValue: (admissionCheck: AdmissionCheck) => admissionCheck.parametersDisplay,
          },
          {
            id: 'retryDelayMinutes',
            label: t('Retry Delay (Minutes)'),
            getValue: (admissionCheck: AdmissionCheck) => admissionCheck.retryDelayMinutes,
          },
          {
            id: 'status',
            label: t('Status'),
            getValue: (admissionCheck: AdmissionCheck) => admissionCheck.statusDisplay,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
