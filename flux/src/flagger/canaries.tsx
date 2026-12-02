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

import { Icon } from '@iconify/react';
import { K8s, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  DateLabel,
  Link,
  Loader,
  SectionBox,
  Table,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import type { KubeCRD } from '@kinvolk/headlamp-plugin/lib/k8s/crd';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import FlaggerAvailabilityCheck, { useCanary } from './availabilitycheck';
import { getCanaryResourceClass } from './canaryResourceClass';
import CanaryStatus from './canarystatus';
import { DeploymentProgress } from './deploymentprogress';

export default function Canaries() {
  const { t } = useTranslation();
  const [canary] = useCanary();
  const canaryResourceClass = React.useMemo(() => getCanaryResourceClass(canary), [canary]);

  return (
    <FlaggerAvailabilityCheck>
      {canaryResourceClass ? (
        <CanaryList canaryResourceClass={canaryResourceClass} />
      ) : (
        <Loader title={t('Loading...')} />
      )}
    </FlaggerAvailabilityCheck>
  );
}

function CanaryList({ canaryResourceClass }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [canaries] = canaryResourceClass.useList();
  const [deployments] = K8s.ResourceClasses.Deployment.useList();

  // Calculate pod counts for canary and primary deployments
  const canariesWithPodCounts: [
    {
      canaryPodCount: number;
      primaryPodCount: number;
      hasAbTesting: boolean;
      abHeaders: string;
      abCookies: string;
      status?: {
        phase?: string;
      };
      cluster?: string;
    } & KubeCRD
  ] = React.useMemo(() => {
    if (!canaries || !deployments) return null;
    return canaries.map(canary => {
      const targetName = canary?.jsonData?.spec?.targetRef?.name;
      const namespace = canary?.jsonData?.metadata?.namespace;

      // Find the original canary deployment
      // With several clusters selected, a Deployment of the same name can exist
      // in another cluster, so match the cluster as well.
      const canaryDeployment = deployments.find(
        d =>
          d.cluster === canary.cluster &&
          d.jsonData.metadata.name === targetName &&
          d.jsonData.metadata.namespace === namespace
      );
      // Find the primary deployment (with -primary suffix)
      const primaryDeployment = deployments.find(
        d =>
          d.cluster === canary.cluster &&
          d.jsonData.metadata.name === `${targetName}-primary` &&
          d.jsonData.metadata.namespace === namespace
      );

      const abTesting = canary?.jsonData?.spec?.service?.match || [];
      // Check if A/B testing is enabled
      const hasAbTesting = abTesting.length > 0;

      // Format A/B testing headers or cookies
      const abHeaders = abTesting
        .filter(match => match.headers)
        .map(match => Object.keys(match.headers)[0])
        .join(', ');

      const abCookies = abTesting
        .filter(match => match.cookies)
        .map(match => Object.keys(match.cookies)[0])
        .join(', ');

      return {
        ...canary.jsonData,
        // The row is rebuilt from jsonData, which does not carry the cluster
        // the Canary was listed from; keep it so the row's links open there.
        cluster: canary.cluster,
        canaryPodCount: canaryDeployment?.status?.readyReplicas || 0,
        primaryPodCount: primaryDeployment?.status?.readyReplicas || 0,
        hasAbTesting,
        abHeaders,
        abCookies,
      };
    });
  }, [canaries, deployments]);

  return (
    <SectionBox title={t('Canaries')}>
      <Table
        data={canariesWithPodCounts}
        columns={[
          {
            header: t('Name'),
            accessorKey: 'metadata.name',
            Cell: ({ row: { original: item } }) => {
              return (
                <Link
                  routeName={`/flux/flagger/canaries/:namespace/:name`}
                  params={{
                    name: item.metadata.name,
                    namespace: item.metadata.namespace,
                  }}
                  activeCluster={item.cluster}
                >
                  <Box alignItems="center" display="flex">
                    <Box mr={0.5}>{item.metadata.name}</Box>
                    <Icon icon="mdi:bird" color="#fff200" width={'20'} aria-hidden="true" />
                  </Box>
                </Link>
              );
            },
          },
          {
            header: t('Status'),
            accessorKey: 'status.phase',
            Cell: ({ row: { original: item } }) => {
              // Correctly extract the phase from the status object
              const phase = item?.status?.phase || t('Unknown');
              return <CanaryStatus status={phase} />;
            },
          },
          {
            header: t('Namespace'),
            accessorKey: 'metadata.namespace',
            Cell: ({ row: { original: item } }) => (
              <Link
                routeName={'namespace'}
                params={{ name: item.metadata.namespace }}
                activeCluster={item.cluster}
              >
                {item.metadata.namespace}
              </Link>
            ),
          },
          {
            header: t('Target'),
            accessorKey: 'spec.targetRef.name',
            Cell: ({ row: { original: item } }) => {
              const kind = item?.spec?.targetRef?.kind;
              const namespace = item?.spec?.targetRef?.namespace || item?.metadata?.namespace;
              const name = item?.spec?.targetRef?.name;
              return (
                <Link
                  routeName={`${kind.toLowerCase()}`}
                  params={{ name, namespace }}
                  activeCluster={item.cluster}
                >
                  {name}
                </Link>
              );
            },
          },
          {
            header: t('Progress'),
            Cell: ({ row: { original: item } }) => <DeploymentProgress canary={item} />,
          },
          {
            header: t('Canary Pods'),
            Cell: ({ row: { original: item } }) => item?.canaryPodCount || 0,
          },
          {
            header: t('Primary Pods'),
            Cell: ({ row: { original: item } }) => item?.primaryPodCount || 0,
          },
          {
            header: t('A/B Testing'),
            Cell: ({ row: { original: item } }) =>
              item?.hasAbTesting ? (
                <Box display="flex" alignItems="center">
                  <Icon
                    icon="mdi:check"
                    color={theme.palette.success.main}
                    width="20"
                    aria-label={t('Enabled')}
                  />
                </Box>
              ) : (
                <Box display="flex" alignItems="center">
                  <Icon icon="mdi:close" color="#f44336" width="20" aria-label={t('Disabled')} />
                </Box>
              ),
          },
          {
            header: t('A/B Headers'),
            Cell: ({ row: { original: item } }) => item?.abHeaders || '-',
          },
          {
            header: t('A/B Cookies'),
            Cell: ({ row: { original: item } }) => item?.abCookies || '-',
          },
          {
            header: t('Configuration'),
            Cell: ({ row: { original: item } }) => (
              <Box>
                <Box>
                  {t('Max Weight')}: {item.spec.analysis.maxWeight}
                </Box>
                <Box>
                  {t('Step Weight')}: {item.spec.analysis.stepWeight}
                </Box>
                <Box>
                  {t('Threshold')}: {item.spec.analysis.threshold}
                </Box>
                <Box>
                  {t('Interval')}: {item.spec.analysis.interval}
                </Box>
              </Box>
            ),
          },
          {
            header: t('Age'),
            accessorKey: 'metadata.creationTimestamp',
            Cell: ({ row: { original: item } }) => {
              return <DateLabel date={item.metadata.creationTimestamp} />;
            },
          },
        ]}
      />
    </SectionBox>
  );
}
