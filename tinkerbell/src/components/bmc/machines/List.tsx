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
import { BmcMachine } from '../../../resources/bmcMachine';
import { fallback, renderStatus } from '../../common/listHelpers';

/**
 * Renders the Tinkerbell BMC Machine list view.
 */
export function BmcMachineList() {
  const columns: (ColumnType | ResourceTableColumn<BmcMachine>)[] = [
    'name',
    'namespace',
    {
      id: 'powerState',
      label: 'Power State',
      getValue: item => fallback(item.status?.powerState),
      render: item => renderStatus(item.status?.powerState),
    },
    {
      id: 'conditions',
      label: 'Conditions',
      getValue: item => fallback(item.status?.conditions?.at(-1)?.type),
    },
    'age',
  ];

  return (
    <ResourceListView
      title="BMC Machines"
      resourceClass={BmcMachine}
      columns={columns}
      reflectInURL="tinkerbell-bmc-machines"
      id="tinkerbell-bmc-machines"
    />
  );
}
