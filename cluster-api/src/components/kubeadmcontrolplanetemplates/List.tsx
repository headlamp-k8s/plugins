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
import { Loader, ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { KubeadmControlPlaneTemplate } from '../../resources/kubeadmcontrolplanetemplate';
import { useCapiApiVersion } from '../../utils/capiVersion';

interface KubeadmControlPlaneTemplatesListWithDataProps {
  KCPTClass: typeof KubeadmControlPlaneTemplate;
}

function KubeadmControlPlaneTemplatesListWithData({
  KCPTClass,
}: KubeadmControlPlaneTemplatesListWithDataProps) {
  const { t } = useTranslation();
  return (
    <ResourceListView
      title={t('Kubeadm Control Plane Templates')}
      resourceClass={KCPTClass}
      columns={['name', 'namespace', 'age']}
    />
  );
}

export function KubeadmControlPlaneTemplatesList() {
  const { t } = useTranslation();
  const version = useCapiApiVersion(KubeadmControlPlaneTemplate.crdName, 'v1beta1');
  const VersionedKCPT = useMemo(
    () =>
      version ? KubeadmControlPlaneTemplate.withApiVersion(version) : KubeadmControlPlaneTemplate,
    [version]
  );
  if (!version) return <Loader title={t('Detecting KCP Template version')} />;
  return <KubeadmControlPlaneTemplatesListWithData KCPTClass={VersionedKCPT} />;
}
