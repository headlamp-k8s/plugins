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

import { DetailsGrid } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { WorkloadPriorityClass } from '../../resources/workloadPriorityClass';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import { RelatedWorkloadsByPriorityClassSection } from '../common/RelatedResources';

export default function WorkloadPriorityClassDetail(props: { name?: string; cluster?: string }) {
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={WorkloadPriorityClass}
      resourceLabel="WorkloadPriorityClasses"
      verb="get"
      cluster={cluster}
    >
      <DetailsGrid
        resourceType={WorkloadPriorityClass}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={wpc =>
          wpc
            ? [
                {
                  name: 'Value',
                  value: wpc.valueDisplay,
                },
                {
                  name: 'Description',
                  value: wpc.descriptionDisplay,
                },
              ]
            : []
        }
        extraSections={wpc =>
          wpc
            ? [
                {
                  id: 'related-workloads',
                  section: (
                    <RelatedWorkloadsByPriorityClassSection
                      priorityClassName={wpc.metadata.name}
                      cluster={wpc.cluster}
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
