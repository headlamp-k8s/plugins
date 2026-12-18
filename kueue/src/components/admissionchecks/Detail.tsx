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
import { ConditionsSection, DetailsGrid } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { AdmissionCheck } from '../../resources/admissionCheck';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import {
  AdmissionCheckClusterQueuesSection,
  AdmissionCheckWorkloadsSection,
} from '../common/RelatedResources';

/** Build the standard Headlamp conditions section for AdmissionCheck status. */
function getConditionsSection(admissionCheck: AdmissionCheck) {
  if (!admissionCheck.conditions.length) {
    return null;
  }

  return {
    id: 'conditions',
    section: <ConditionsSection resource={admissionCheck.jsonData} />,
  };
}

export default function AdmissionCheckDetail(props: { name?: string; cluster?: string }) {
  const { t } = useTranslation();
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={AdmissionCheck}
      resourceLabel={t('AdmissionChecks')}
      verb="get"
      cluster={cluster}
    >
      <DetailsGrid
        resourceType={AdmissionCheck}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={admissionCheck =>
          admissionCheck
            ? [
                {
                  name: t('Controller'),
                  value: admissionCheck.controllerName,
                },
                {
                  name: t('Parameters'),
                  value: admissionCheck.parametersDisplay,
                },
                {
                  name: t('Status'),
                  value: admissionCheck.statusDisplay,
                },
                {
                  name: t('Retry Delay (Minutes)'),
                  value: admissionCheck.retryDelayMinutes,
                },
              ]
            : []
        }
        extraSections={admissionCheck =>
          admissionCheck
            ? [
                getConditionsSection(admissionCheck),
                {
                  id: 'admission-check-cluster-queues',
                  section: (
                    <AdmissionCheckClusterQueuesSection
                      checkName={admissionCheck.metadata.name}
                      cluster={admissionCheck.cluster}
                    />
                  ),
                },
                {
                  id: 'admission-check-workloads',
                  section: (
                    <AdmissionCheckWorkloadsSection
                      checkName={admissionCheck.metadata.name}
                      cluster={admissionCheck.cluster}
                    />
                  ),
                },
              ].filter(Boolean)
            : []
        }
      />
    </KueueAdminResourceAccess>
  );
}
