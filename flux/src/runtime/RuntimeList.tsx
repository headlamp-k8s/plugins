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

/*
Get all pods and then from them get the controllers for flux

1. helm-controller
2. kustomize-controller
3. notification-controller
4. source-controller
5. image-reflector-controller
6. image-automation-controller

*/
import { K8s, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Link, SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';
import SourceLink from '../common/Link';
import Table from '../common/Table';

export function FluxRunTime() {
  const { t } = useTranslation();
  const [pods] = K8s.ResourceClasses.Pod.useList();
  const [crds] = K8s.ResourceClasses.CustomResourceDefinition.useList();
  const helmController = pods?.filter(pod => pod.metadata.labels?.['app'] === 'helm-controller');
  const kustomizeController = pods?.filter(
    pod => pod.metadata.labels?.['app'] === 'kustomize-controller'
  );
  const notificationController = pods?.filter(
    pod => pod.metadata.labels?.['app'] === 'notification-controller'
  );
  const sourceController = pods?.filter(
    pod => pod.metadata.labels?.['app'] === 'source-controller'
  );
  const imageReflectorController = pods?.filter(
    pod => pod.metadata.labels?.['app'] === 'image-reflector-controller'
  );
  const imageAutomationController = pods?.filter(
    pod => pod.metadata.labels?.['app'] === 'image-automation-controller'
  );
  const sourceWatcher = pods?.filter(pod => pod.metadata.labels?.['app'] === 'source-watcher');

  const controllers = helmController?.concat(
    kustomizeController,
    notificationController,
    sourceController,
    imageReflectorController,
    imageAutomationController,
    sourceWatcher
  );

  return (
    <>
      <SectionBox title={t('Controllers')}>
        <Table
          data={controllers}
          columns={[
            {
              extends: 'name',
              routeName: 'pod',
            },
            {
              header: t('Namespace'),
              accessorKey: 'metadata.namespace',
              Cell: ({ row: { original: item } }) => (
                <Link
                  routeName="namespace"
                  params={{ name: item.metadata.namespace }}
                  activeCluster={item.cluster}
                >
                  {item.metadata.namespace}
                </Link>
              ),
            },
            {
              header: t('Status'),
              accessorFn: item => item.status.phase,
            },
            {
              header: t('Image'),
              accessorFn: item => <SourceLink url={item.spec.containers[0].image} />,
            },
          ]}
        />
      </SectionBox>
      <SectionBox title={t('Custom Resource Definitions')}>
        <Table
          data={crds?.filter(crd => crd.metadata.name.includes('fluxcd.'))}
          columns={[
            {
              extends: 'name',
              routeName: 'crd',
            },
            {
              header: t('Scope'),
              accessorFn: item => item.spec.scope,
            },
            {
              header: t('Stored Versions'),
              accessorFn: item => item?.status?.storedVersions.join(', '),
            },
          ]}
        />
      </SectionBox>
    </>
  );
}
