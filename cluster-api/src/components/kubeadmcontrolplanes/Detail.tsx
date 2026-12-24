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
  EmptyContent,
  Link,
  Loader,
  type NameValueTableRow,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import CustomResourceDefinition from '@kinvolk/headlamp-plugin/lib/k8s/crd';
import { localeDate } from '@kinvolk/headlamp-plugin/lib/Utils';
import { Typography } from '@mui/material';
import { useMemo } from 'react';
import { useParams } from 'react-router';
import { getKCPInitialized, KubeadmControlPlane } from '../../resources/kubeadmcontrolplane';
import { useCapiApiVersion } from '../../utils/capiVersion';
import { getKubeadmControlPlaneActions } from '../actions';
import {
  KubeadmConfigSection,
  OwnedMachinesSection,
  renderReplicas,
  renderUpdateStrategy,
  showReplicas,
  showUpdateStrategy,
  TemplateSection,
} from '../common/index';

/**
 * Props for the KubeadmControlPlaneDetail component.
 * @see https://cluster-api.sigs.k8s.io/tasks/kubeadm-control-plane/
 */
interface KubeadmControlPlaneDetailProps {
  /** The Headlamp node object containing the KubeadmControlPlane resource */
  node?: {
    /** The actual KubeadmControlPlane resource object */
    kubeObject: KubeadmControlPlane;
  };
}

/**
 * Main detail view component for the KubeadmControlPlane resource.
 */
export function KubeadmControlPlaneDetail({ node }: KubeadmControlPlaneDetailProps) {
  const { t } = useTranslation();
  const { name: nameParam, namespace: namespaceParam } = useParams<{
    name: string;
    namespace: string;
  }>();
  const crName = nameParam || node?.kubeObject?.metadata?.name;
  const namespace = namespaceParam || node?.kubeObject?.metadata?.namespace;

  if (!crName) return <EmptyContent color="error">{t('Missing resource name')}</EmptyContent>;

  return (
    <KubeadmControlPlaneDetailContent
      crName={crName}
      namespace={namespace}
      crdName={KubeadmControlPlane.crdName}
    />
  );
}

/**
 * Props for the KubeadmControlPlaneDetailContent wrapper.
 */
interface KubeadmControlPlaneDetailContentProps {
  /** The resource name from the URL params */
  crName: string;
  /** The namespace from the URL params */
  namespace?: string;
  /** The fully qualified CRD name */
  crdName: string;
}

/**
 * Wrapper component to detect CAPI API version for a KubeadmControlPlane.
 *
 * @param props - Component properties.
 */
function KubeadmControlPlaneDetailContent(props: KubeadmControlPlaneDetailContentProps) {
  const { t } = useTranslation();
  const { crName, namespace, crdName } = props;
  const apiVersion = useCapiApiVersion(crdName, 'v1beta1');
  const VersionedKubeadmControlPlane = useMemo(
    () => (apiVersion ? KubeadmControlPlane.withApiVersion(apiVersion) : KubeadmControlPlane),
    [apiVersion]
  );
  if (!apiVersion) return <Loader title={t('Detecting Cluster API version')} />;

  return (
    <KubeadmControlPlaneDetailWithData
      crName={crName}
      namespace={namespace}
      crdName={crdName}
      VersionedKCP={VersionedKubeadmControlPlane}
      apiVersion={apiVersion}
    />
  );
}

/**
 * Props for the versioned KubeadmControlPlane detail view.
 */
interface KubeadmControlPlaneDetailWithDataProps extends KubeadmControlPlaneDetailContentProps {
  /** The resource class bound to the detected API version */
  VersionedKCP: typeof KubeadmControlPlane;
  /** The detected CAPI API version (e.g., v1beta1, v1beta2) */
  apiVersion: string;
}

/**
 * Renders the final KubeadmControlPlane detail view with all fetched data.
 *
 * @param props - Component properties including the versioned class and version.
 */
function KubeadmControlPlaneDetailWithData({
  crName,
  namespace,
  VersionedKCP,
  crdName,
}: KubeadmControlPlaneDetailWithDataProps) {
  const { t } = useTranslation();
  const [crd] = CustomResourceDefinition.useGet(crdName, undefined);
  const [item, itemError] = VersionedKCP.useGet(crName, namespace ?? undefined);

  if (itemError && !item) {
    return (
      <EmptyContent color="error">
        {t('Error loading KubeadmControlPlane {{name}}: {{message}}', {
          name: crName,
          message: itemError?.message,
        })}
      </EmptyContent>
    );
  }
  if (!item) return <Loader title={t('Loading KubeadmControlPlane details')} />;

  const spec = item.spec;
  const failure = item.failure;
  const initialized = getKCPInitialized(item.jsonData);

  const extraInfo: NameValueTableRow[] = [
    {
      name: t('Definition'),
      value: (
        <Link routeName="crd" params={{ name: crdName }}>
          {crdName}
        </Link>
      ),
      hide: !crd,
    },
    {
      name: t('Cluster'),
      value: item.metadata?.labels?.['cluster.x-k8s.io/cluster-name'] ?? '-',
    },
    {
      name: t('Replicas'),
      value: renderReplicas(item, t),
      hide: !showReplicas(item),
    },
    {
      name: t('Initialized'),
      value:
        initialized !== undefined ? (
          <StatusLabel status={initialized ? 'success' : 'warning'}>
            {initialized ? t('True') : t('False')}
          </StatusLabel>
        ) : (
          '-'
        ),
    },
    {
      name: t('Update Strategy'),
      value: renderUpdateStrategy(item),
      hide: !showUpdateStrategy(item),
    },
    {
      name: t('Version'),
      value: spec?.version ?? '-',
    },
    {
      name: t('Observed Generation'),
      value:
        item.status?.observedGeneration !== undefined
          ? `${item.status?.observedGeneration} / ${item.metadata?.generation ?? '-'}`
          : '-',
      hide: item.status?.observedGeneration === undefined,
    },
    ...(failure?.failureReason
      ? [
          {
            name: t('Failure Reason'),
            value: <StatusLabel status="error">{failure.failureReason}</StatusLabel>,
          },
        ]
      : []),
    ...(failure?.failureMessage
      ? [
          {
            name: t('Failure Message'),
            value: (
              <Typography component="span" sx={{ color: 'error.main' }}>
                {failure.failureMessage}
              </Typography>
            ),
          },
        ]
      : []),
    ...(item.deletionTimeouts
      ? [
          {
            name: t('Node Drain Timeout'),
            value: item.deletionTimeouts.nodeDrain ?? '-',
          },
          {
            name: t('Node Volume Detach Timeout'),
            value: item.deletionTimeouts.nodeVolumeDetach ?? '-',
          },
          {
            name: t('Node Deletion Timeout'),
            value: item.deletionTimeouts.nodeDeletion ?? '-',
          },
        ]
      : []),
  ];

  const kubeadmConfigSpec = spec?.kubeadmConfigSpec;

  return (
    <DetailsGrid
      resourceType={VersionedKCP}
      withEvents
      name={crName}
      namespace={namespace ?? undefined}
      actions={kcp => (kcp ? getKubeadmControlPlaneActions(kcp) : [])}
      extraInfo={() => extraInfo}
      extraSections={kcp => [
        {
          id: 'cluster-api.kcp-conditions',
          section: (
            <ConditionsSection
              resource={{
                ...kcp.jsonData,
                status: {
                  ...kcp.jsonData.status,
                  conditions: kcp.conditions,
                },
              }}
            />
          ),
        },
        {
          id: 'cluster-api.kcp-machines',
          section: <OwnedMachinesSection resource={kcp} hideColumns={['owner']} />,
        },

        {
          id: 'cluster-api.kcp-machine-template',
          section: (
            <SectionBox title={t('Machine Template')}>
              <TemplateSection item={kcp} />
            </SectionBox>
          ),
        },
        ...(kcp.lastRemediation
          ? [
              {
                id: 'cluster-api.kcp-remediation',
                section: (
                  <SectionBox title={t('Remediation')}>
                    <SimpleTable
                      columns={[
                        {
                          label: t('Machine'),
                          getter: (row: { machine: string }) => row.machine,
                        },
                        {
                          label: t('Time'),
                          getter: (row: { time: string }) => localeDate(row.time),
                        },
                        {
                          label: t('Retry Count'),
                          getter: (row: { retryCount: number }) => row.retryCount,
                        },
                      ]}
                      data={[kcp.lastRemediation]}
                    />
                  </SectionBox>
                ),
              },
            ]
          : []),

        ...(kubeadmConfigSpec
          ? [
              {
                id: 'cluster-api.kcp-kubeadm-config-spec',
                section: (
                  <KubeadmConfigSection
                    kubeadmConfigSpec={kubeadmConfigSpec}
                    title={t('KubeadmConfig Spec')}
                  />
                ),
              },
            ]
          : []),
      ]}
    />
  );
}
