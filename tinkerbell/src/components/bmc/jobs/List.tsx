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

import {
  type ColumnType,
  ResourceListView,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { BmcJob } from '../../../resources/bmcJob';
import { activeConditionType } from '../../../resources/common';
import { countLabel, fallback, renderStatus } from '../../common/listHelpers';

/**
 * Renders the Tinkerbell BMC Job list view.
 */
export function BmcJobList() {
  const columns: (ColumnType | ResourceTableColumn<BmcJob>)[] = [
    'name',
    'namespace',
    {
      id: 'machine',
      label: 'Machine',
      getValue: item => fallback(item.spec?.machineRef?.name),
    },
    {
      id: 'tasks',
      label: 'Tasks',
      getValue: item => countLabel(item.spec?.tasks?.length, 'task'),
    },
    {
      id: 'status',
      label: 'Status',
      gridTemplate: 'max-content',
      getValue: item => fallback(activeConditionType(item.status?.conditions)),
      render: item => renderStatus(activeConditionType(item.status?.conditions)),
    },
    {
      id: 'started',
      label: 'Started',
      getValue: item => fallback(item.status?.startTime),
    },
    {
      id: 'completed',
      label: 'Completed',
      getValue: item => fallback(item.status?.completionTime),
    },
    'age',
  ];

  return (
    <ResourceListView
      title="BMC Jobs"
      resourceClass={BmcJob}
      columns={columns}
      reflectInURL="tinkerbell-bmc-jobs"
      id="tinkerbell-bmc-jobs"
    />
  );
}
