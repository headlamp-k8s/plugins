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
import { Hardware } from '../../resources/hardware';
import { fallback, renderFallback } from '../common/listHelpers';
import { getHardwareAgentID } from './helpers';

/**
 * Renders the Tinkerbell Hardware list view.
 *
 * @returns Hardware list view with network and provisioning columns.
 */
export function HardwareList() {
  const columns: (ColumnType | ResourceTableColumn<Hardware>)[] = [
    'name',
    'namespace',
    {
      id: 'agentID',
      label: 'Agent ID',
      getValue: item => getHardwareAgentID(item),
      render: item => renderFallback(getHardwareAgentID(item)),
    },
    {
      id: 'mac',
      label: 'MAC',
      getValue: item => fallback(item.spec?.interfaces?.[0]?.dhcp?.mac),
      render: item => renderFallback(item.spec?.interfaces?.[0]?.dhcp?.mac),
    },
    {
      id: 'address',
      label: 'Address',
      getValue: item => fallback(item.spec?.interfaces?.[0]?.dhcp?.ip?.address),
      render: item => renderFallback(item.spec?.interfaces?.[0]?.dhcp?.ip?.address),
    },
    {
      id: 'hostname',
      label: 'Hostname',
      getValue: item => fallback(item.spec?.interfaces?.[0]?.dhcp?.hostname),
      render: item => renderFallback(item.spec?.interfaces?.[0]?.dhcp?.hostname),
    },
    'age',
  ];

  return (
    <ResourceListView
      title="Hardware"
      resourceClass={Hardware}
      columns={columns}
      reflectInURL="tinkerbell-hardware"
      id="tinkerbell-hardware"
    />
  );
}
