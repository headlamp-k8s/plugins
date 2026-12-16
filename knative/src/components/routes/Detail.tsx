/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { DetailsGrid, Link } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { useParams } from 'react-router-dom';
import { useClusters } from '../../hooks/useClusters';
import { useKnativeInstalled } from '../../hooks/useKnativeInstalled';
import { KnativeRoute } from '../../resources/knative';
import { formatTraffic } from '../../utils/servingResources';
import ConditionsSection from '../common/ConditionsSection';
import { NotInstalledBanner } from '../common/NotInstalledBanner';
import { ExternalUrl } from '../common/ResourceListCells';

/**
 * Shows the detail page of a Knative Route: the Service it serves, the URL it is reachable on,
 * how its traffic is split over revisions, and its conditions.
 *
 * @returns The detail page, or the banner when Knative Serving is not installed.
 */
export function RouteDetail() {
  const { name, namespace } = useParams<{ namespace: string; name: string }>();
  const clusters = useClusters();
  const { isKnativeInstalled, isKnativeCheckLoading } = useKnativeInstalled('serving', clusters);

  if (!isKnativeInstalled) {
    return <NotInstalledBanner isLoading={isKnativeCheckLoading} />;
  }

  return (
    <DetailsGrid
      resourceType={KnativeRoute}
      name={name}
      namespace={namespace}
      withEvents
      extraInfo={route => {
        if (!route) return null;
        return [
          {
            name: 'Service',
            value: route.parentService ? (
              <Link
                routeName="kserviceDetails"
                params={{ namespace: route.metadata.namespace, name: route.parentService }}
                activeCluster={route.cluster}
              >
                {route.parentService}
              </Link>
            ) : (
              '-'
            ),
          },
          {
            name: 'URL',
            value: <ExternalUrl url={route.url} />,
          },
          {
            name: 'Traffic',
            value: formatTraffic(route.traffic) || '-',
          },
        ];
      }}
      extraSections={route => {
        if (!route?.status?.conditions) return [];
        return [
          {
            id: 'knative.route-conditions',
            section: <ConditionsSection conditions={route.status.conditions} />,
          },
        ];
      }}
    />
  );
}
