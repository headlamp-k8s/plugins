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

import { ResourceListView } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { WorkloadPriorityClass } from '../../resources/workloadPriorityClass';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';

export default function WorkloadPriorityClassList() {
  return (
    <KueueAdminResourceAccess
      resourceClass={WorkloadPriorityClass}
      resourceLabel="WorkloadPriorityClasses"
      verb="list"
    >
      <ResourceListView
        title="Kueue WorkloadPriorityClasses"
        resourceClass={WorkloadPriorityClass}
        columns={[
          'name',
          {
            id: 'value',
            label: 'Value',
            getValue: (item: WorkloadPriorityClass) => item.value,
            gridTemplate: 'min-content',
          },
          {
            id: 'description',
            label: 'Description',
            getValue: (item: WorkloadPriorityClass) => item.descriptionDisplay,
          },
          'age',
        ]}
      />
    </KueueAdminResourceAccess>
  );
}
