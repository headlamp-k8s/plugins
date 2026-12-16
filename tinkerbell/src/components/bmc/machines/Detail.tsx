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

import { ConditionsSection, DetailsGrid } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useParams } from 'react-router-dom';
import { BmcMachine } from '../../../resources/bmcMachine';
import { statusValue } from '../../common/detailHelpers';
import type { TinkerbellDetailProps } from '../../common/detailTypes';

/**
 * Renders the Tinkerbell BMC Machine detail view.
 *
 * @returns BMC Machine detail page with power, connection, and conditions.
 */
export function BmcMachineDetail(props: TinkerbellDetailProps = {}) {
  const params = useParams<{ namespace: string; name: string }>();
  const namespace = props.namespace ?? params.namespace;
  const name = props.name ?? params.name;

  return (
    <DetailsGrid
      resourceType={BmcMachine}
      name={name}
      namespace={namespace}
      cluster={props.cluster}
      extraInfo={item =>
        item ? [{ name: 'Power State', value: statusValue(item.status?.powerState) }] : []
      }
      extraSections={item =>
        item
          ? [
              {
                id: 'tinkerbell.bmc-machine-conditions',
                section: <ConditionsSection resource={item.jsonData} />,
              },
            ]
          : []
      }
    />
  );
}
