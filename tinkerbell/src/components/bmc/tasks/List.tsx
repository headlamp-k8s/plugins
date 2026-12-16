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
import { BmcTask } from '../../../resources/bmcTask';
import { activeConditionType } from '../../../resources/common';
import { fallback, renderStatus } from '../../common/listHelpers';

/**
 * Gets the BMC operation name from the task data key.
 *
 * @param item - BMC Task resource to inspect.
 * @returns First task data key, or a fallback field if present.
 */
function getTaskOperation(item: BmcTask): string {
  const task = item.spec?.task;
  const taskKey = task ? Object.keys(task)[0] : undefined;

  return fallback(taskKey ?? task?.type ?? task?.action);
}

/**
 * Renders the Tinkerbell BMC Task list view.
 */
export function BmcTaskList() {
  const columns: (ColumnType | ResourceTableColumn<BmcTask>)[] = [
    'name',
    'namespace',
    {
      id: 'operation',
      label: 'Operation',
      getValue: item => getTaskOperation(item),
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
      title="BMC Tasks"
      resourceClass={BmcTask}
      columns={columns}
      reflectInURL="tinkerbell-bmc-tasks"
      id="tinkerbell-bmc-tasks"
    />
  );
}
