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
import {
  ConditionsSection,
  DetailsGrid,
  Loader,
  MetadataDictGrid,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { useParams } from 'react-router';
import { MachineHealthCheck } from '../../resources/machinehealthcheck';
import { useCapiApiVersion } from '../../utils/capiVersion';
import { getMachineHealthCheckActions } from '../actions';
import { HealthCheckSection } from '../common';

interface MachineHealthCheckNode {
  kubeObject: MachineHealthCheck;
}

/**
 * Main detail view for a MachineHealthCheck resource.
 * @see https://cluster-api.sigs.k8s.io/tasks/healthcheck.html
 *
 * @param props - Component properties including optional node from a list.
 */
export function MachineHealthCheckDetail({ node }: { node?: MachineHealthCheckNode }) {
  const { t } = useTranslation();
  const { name: nameParam, namespace: namespaceParam } = useParams<{
    name: string;
    namespace: string;
  }>();

  const crName = nameParam || node?.kubeObject?.metadata?.name;
  const namespace = namespaceParam || node?.kubeObject?.metadata?.namespace;

  if (!crName) return null; // Or handle error

  const apiVersion = useCapiApiVersion(MachineHealthCheck.crdName, 'v1beta1');
  const VersionedMachineHealthCheck = useMemo(
    () => (apiVersion ? MachineHealthCheck.withApiVersion(apiVersion) : MachineHealthCheck),
    [apiVersion]
  );

  if (!apiVersion) return <Loader title={t('Detecting MachineHealthCheck version')} />;

  return (
    <>
      <DetailsGrid
        resourceType={VersionedMachineHealthCheck}
        withEvents
        name={crName}
        namespace={namespace}
        actions={resource => (resource ? getMachineHealthCheckActions(resource) : [])}
        extraInfo={item => {
          return [
            {
              name: t('Cluster Name'),
              value: item.spec?.clusterName,
            },
            {
              name: t('Node Startup Timeout'),
              value: item.spec?.checks?.nodeStartupTimeoutSeconds
                ? `${item.spec.checks.nodeStartupTimeoutSeconds}s`
                : item.spec?.nodeStartupTimeout
                ? `${item.spec.nodeStartupTimeout}`
                : t('Not set'),
            },
            {
              name: t('Expected Machines'),
              value: item.status?.expectedMachines,
            },
            {
              name: t('Current Healthy'),
              value: item.status?.currentHealthy,
            },
            {
              name: t('Selector'),
              value: item.spec?.selector && (
                <MetadataDictGrid
                  dict={item.spec?.selector.matchLabels as Record<string, string>}
                />
              ),
            },
            {
              name: t('Targets'),
              value: item.status?.targets?.join(', '),
            },
            {
              name: t('Remediations Allowed'),
              value: item.status?.remediationsAllowed,
            },
            {
              name: t('Remediation Template'),
              value: item.spec?.remediationTemplate?.metadata?.name,
            },
            {
              name: t('Observed Generation'),
              value:
                item.status?.observedGeneration !== undefined
                  ? `${item.status.observedGeneration} / ${item.metadata?.generation ?? '-'}`
                  : '-',
              hide: item.status?.observedGeneration === undefined,
            },
          ];
        }}
        extraSections={item =>
          item && [
            {
              id: 'cluster-api.machine-health-check-health',
              section: (
                <HealthCheckSection
                  machineHealthCheck={item.spec}
                  title={t('Health Check Configuration')}
                />
              ),
            },
            {
              id: 'cluster-api.machine-health-check-conditions',
              section: (
                <ConditionsSection
                  resource={{
                    ...item.jsonData,
                    status: {
                      ...item.jsonData.status,
                      conditions: item.conditions,
                    },
                  }}
                />
              ),
            },
          ]
        }
      />
    </>
  );
}
