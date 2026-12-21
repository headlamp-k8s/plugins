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
import { KnativeConfiguration } from '../../resources/knative';
import ConditionsSection from '../common/ConditionsSection';
import { NotInstalledBanner } from '../common/NotInstalledBanner';

/**
 * Shows the detail page of a Knative Configuration: the Service it belongs to, the revisions it
 * last created and last saw become ready, the template settings every revision it creates
 * inherits, and its conditions.
 *
 * @returns The detail page, or the banner when Knative Serving is not installed.
 */
export function ConfigurationDetail() {
  const { name, namespace } = useParams<{ namespace: string; name: string }>();
  const clusters = useClusters();
  const { isKnativeInstalled, isKnativeCheckLoading } = useKnativeInstalled('serving', clusters);

  if (!isKnativeInstalled) {
    return <NotInstalledBanner isLoading={isKnativeCheckLoading} />;
  }

  return (
    <DetailsGrid
      resourceType={KnativeConfiguration}
      name={name}
      namespace={namespace}
      withEvents
      extraInfo={config => {
        if (!config) return null;
        const template = config.spec?.template?.spec;
        const revisionRow = (revisionName: string | undefined) =>
          revisionName ? (
            <Link
              routeName="revisionDetails"
              params={{ namespace: config.metadata.namespace, name: revisionName }}
              activeCluster={config.cluster}
            >
              {revisionName}
            </Link>
          ) : (
            '-'
          );

        return [
          {
            name: 'Service',
            value: config.parentService ? (
              <Link
                routeName="kserviceDetails"
                params={{ namespace: config.metadata.namespace, name: config.parentService }}
                activeCluster={config.cluster}
              >
                {config.parentService}
              </Link>
            ) : (
              '-'
            ),
          },
          {
            name: 'Latest Created Revision',
            value: revisionRow(config.status?.latestCreatedRevisionName),
          },
          {
            name: 'Latest Ready Revision',
            value: revisionRow(config.status?.latestReadyRevisionName),
          },
          {
            name: 'Container Concurrency',
            value: template?.containerConcurrency ?? 'Default',
          },
          {
            name: 'Timeout (Seconds)',
            value: template?.timeoutSeconds ?? 'Default',
          },
        ];
      }}
      extraSections={config => {
        if (!config?.status?.conditions) return [];
        return [
          {
            id: 'knative.configuration-conditions',
            section: <ConditionsSection conditions={config.status.conditions} />,
          },
        ];
      }}
    />
  );
}
