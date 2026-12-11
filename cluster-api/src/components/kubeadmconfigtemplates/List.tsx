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
  Link,
  Loader,
  ResourceListView,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { getKCTFailure, KubeadmConfigTemplate } from '../../resources/kubeadmconfigtemplate';
import { useCapiApiVersion } from '../../utils/capiVersion';

interface KCTListWithDataProps {
  KCTClass: typeof KubeadmConfigTemplate;
}
export function KCTListWithData({ KCTClass }: KCTListWithDataProps) {
  return (
    <ResourceListView
      title="Kubeadm Config Templates"
      resourceClass={KCTClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'cluster',
          label: 'Cluster',
          getValue: (item: KubeadmConfigTemplate) =>
            item.metadata?.labels?.['cluster.x-k8s.io/cluster-name'] ?? '-',
          render: (item: KubeadmConfigTemplate) => {
            const name = item.metadata?.labels?.['cluster.x-k8s.io/cluster-name'];
            if (!name) return <>—</>;

            return (
              <Link
                routeName="capicluster"
                params={{ name, namespace: item.metadata?.namespace }}
                activeCluster={item.cluster}
              >
                {name}
              </Link>
            );
          },
        },
        {
          id: 'clusterclass',
          label: 'Cluster Class',
          getValue: (item: KubeadmConfigTemplate) => {
            const cc = item.metadata?.ownerReferences?.find(ref => ref.kind === 'ClusterClass');
            return cc?.name ?? '—';
          },
          render: (item: KubeadmConfigTemplate) => {
            const cc = item.metadata?.ownerReferences?.find(ref => ref.kind === 'ClusterClass');

            if (!cc?.name) return <>—</>;

            return (
              <Link
                routeName="clusterclass"
                params={{ name: cc.name, namespace: item.metadata?.namespace }}
                activeCluster={item.cluster}
              >
                {cc.name}
              </Link>
            );
          },
        },

        {
          id: 'format',
          label: 'Format',
          getValue: (item: KubeadmConfigTemplate) => item.configSpec?.format ?? '—',
        },

        {
          id: 'status',
          label: 'Status',
          getValue: (item: KubeadmConfigTemplate) => {
            const failure = getKCTFailure(item.jsonData);
            return failure?.failureReason ? 0 : 1;
          },
          render: (item: KubeadmConfigTemplate) => {
            const failure = getKCTFailure(item.jsonData);

            if (failure?.failureReason) {
              return <StatusLabel status="error">{failure.failureReason}</StatusLabel>;
            }

            return <StatusLabel status="success">OK</StatusLabel>;
          },
        },

        'age',
      ]}
    />
  );
}
export function KubeadmConfigTemplatesList() {
  const version = useCapiApiVersion(KubeadmConfigTemplate.crdName, 'v1beta1');
  const VersionedKCT = useMemo(
    () => (version ? KubeadmConfigTemplate.withApiVersion(version) : KubeadmConfigTemplate),
    [version]
  );
  if (!version) return <Loader title="Detecting Cluster API version" />;
  return <KCTListWithData KCTClass={VersionedKCT} />;
}
