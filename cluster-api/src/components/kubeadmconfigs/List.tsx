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
  Link,
  Loader,
  ResourceListView,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import React, { useMemo } from 'react';
import { getCondition } from '../../resources/common';
import { KubeadmConfig } from '../../resources/kubeadmconfig';
import { useCapiApiVersion } from '../../utils/capiVersion';
import { renderConditionStatus } from '../common/util';

interface KubeadmConfigsListWithDataProps {
  KubeadmConfigClass: typeof KubeadmConfig;
}

/**
 * Data-fetching wrapper for the KubeadmConfig list.
 *
 * @param props - Component properties.
 * @param props.KubeadmConfigClass - The KubeadmConfig resource class bound to a specific API version.
 */
function KubeadmConfigsListWithData({ KubeadmConfigClass }: KubeadmConfigsListWithDataProps) {
  const { t } = useTranslation();
  return (
    <ResourceListView
      title={t('Kubeadm Configs')}
      resourceClass={KubeadmConfigClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'cluster',
          label: t('Cluster'),
          getValue: (kc: KubeadmConfig) =>
            kc.metadata?.labels?.['cluster.x-k8s.io/cluster-name'] ?? '-',
          render: (kc: KubeadmConfig) => {
            const name = kc.metadata?.labels?.['cluster.x-k8s.io/cluster-name'];
            if (!name) return <>-</>;

            return (
              <Link routeName="capicluster" params={{ name, namespace: kc.metadata?.namespace }}>
                {name}
              </Link>
            );
          },
        },
        {
          id: 'ready',
          label: t('Ready'),
          getValue: (kc: KubeadmConfig) => {
            const cond = getCondition(kc.conditions, 'Ready');
            if (!cond) return 'Unknown';
            return cond?.status;
          },
          render: (kc: KubeadmConfig) =>
            renderConditionStatus(undefined, getCondition(kc.conditions, 'Ready'), {
              trueLabel: t('true'),
              falseLabel: t('false'),
              unknownLabel: t('Unknown'),
              trueStatus: 'success',
              falseStatus: 'error',
            }),
        },
        {
          id: 'dataSecret',
          label: t('Data Secret'),
          getValue: (kc: KubeadmConfig) => kc.status?.dataSecretName ?? '-',
          render: (kc: KubeadmConfig) => {
            const secretName = kc.status?.dataSecretName;
            if (!secretName) return '-';
            return (
              <Link
                routeName="secret"
                params={{ name: secretName, namespace: kc.metadata?.namespace }}
              >
                {secretName}
              </Link>
            );
          },
        },
        {
          id: 'format',
          label: t('Format'),
          getValue: (kc: KubeadmConfig) => kc.spec?.format ?? '-',
          render: (kc: KubeadmConfig) => {
            const format = kc.spec?.format;
            if (!format) return '-';
            return <StatusLabel status="info">{format}</StatusLabel>;
          },
        },
        'age',
      ]}
    />
  );
}

/**
 * Main entry point for the KubeadmConfigs list view.
 * Detects the CAPI version and renders the list with the correct resource class.
 */
export function KubeadmConfigsList() {
  const { t } = useTranslation();
  const version = useCapiApiVersion(KubeadmConfig.crdName, 'v1beta1');
  const VersionedKubeadmConfig = useMemo(
    () => (version ? KubeadmConfig.withApiVersion(version) : KubeadmConfig),
    [version]
  );
  if (!version) return <Loader title={t('Detecting Cluster API version')} />;
  return <KubeadmConfigsListWithData KubeadmConfigClass={VersionedKubeadmConfig} />;
}
