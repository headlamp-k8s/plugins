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

import React from 'react';
import {
  ConditionsSection,
  DetailsGrid,
  Link,
  NameValueTable,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import Pod from '@kinvolk/headlamp-plugin/lib/k8s/pod';
import { useParams } from 'react-router-dom';
import { KafkaBridge } from '../../resources/kafkaBridge';
import { bridgePodSelector, configRows, corsSummary } from '../../utils/bridge';

function BridgePods({ bridge }: { bridge: KafkaBridge }) {
  const [pods, error] = Pod.useList({
    namespace: bridge.getNamespace(),
    labelSelector: bridgePodSelector(bridge.getName()),
  });

  return (
    <SectionBox title="Pods">
      <SimpleTable
        columns={[
          { label: 'Name', getter: (pod: Pod) => <Link kubeObject={pod}>{pod.getName()}</Link> },
          {
            label: 'Ready',
            getter: (pod: Pod) => {
              const s = pod.getDetailedStatus();
              return `${s.readyContainers}/${s.totalContainers}`;
            },
          },
          { label: 'Status', getter: (pod: Pod) => pod.getDetailedStatus().reason },
          { label: 'Restarts', getter: (pod: Pod) => pod.getDetailedStatus().restarts },
          { label: 'Node', getter: (pod: Pod) => pod.spec?.nodeName ?? '-' },
        ]}
        data={pods}
        errorMessage={error ? String(error) : undefined}
        emptyMessage="No bridge pods found."
      />
    </SectionBox>
  );
}

function ConfigSection({ title, config }: { title: string; config?: Record<string, unknown> }) {
  const rows = configRows(config);
  if (rows.length === 0) {
    return null;
  }
  return (
    <SectionBox title={title}>
      <NameValueTable rows={rows} />
    </SectionBox>
  );
}

export function KafkaBridgeDetail(props: { namespace?: string; name?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name } = props;

  return (
    <DetailsGrid
      resourceType={KafkaBridge}
      name={name}
      namespace={namespace}
      withEvents
      extraInfo={item =>
        item
          ? [
              { name: 'Replicas', value: `${item.currentReplicas}/${item.desiredReplicas}` },
              { name: 'Bootstrap servers', value: item.bootstrapServers || '-' },
              { name: 'HTTP URL', value: item.bridgeUrl || '-' },
              { name: 'Status', value: String(item.readyStatus ?? 'Unknown') },
            ]
          : []
      }
      extraSections={item =>
        item
          ? [
              {
                id: 'spec',
                section: (
                  <SectionBox title="Spec">
                    <NameValueTable
                      rows={[
                        { name: 'HTTP port', value: item.httpPort },
                        { name: 'CORS', value: corsSummary(item.spec?.http?.cors) },
                        { name: 'Image', value: item.spec?.image ?? '-' },
                        { name: 'Authentication', value: item.authType },
                        {
                          name: 'TLS trusted certs',
                          value: item.spec?.tls?.trustedCertificates?.length ?? 0,
                        },
                        {
                          name: 'Consumer',
                          value: item.spec?.consumer?.enabled === false ? 'Disabled' : 'Enabled',
                        },
                        {
                          name: 'Consumer timeout',
                          value:
                            item.spec?.consumer?.timeoutSeconds !== undefined
                              ? `${item.spec.consumer.timeoutSeconds}s`
                              : '-',
                        },
                        {
                          name: 'Producer',
                          value: item.spec?.producer?.enabled === false ? 'Disabled' : 'Enabled',
                        },
                      ]}
                    />
                  </SectionBox>
                ),
              },
              {
                id: 'producer-config',
                section: (
                  <ConfigSection title="Producer config" config={item.spec?.producer?.config} />
                ),
              },
              {
                id: 'consumer-config',
                section: (
                  <ConfigSection title="Consumer config" config={item.spec?.consumer?.config} />
                ),
              },
              {
                id: 'admin-config',
                section: (
                  <ConfigSection
                    title="Admin client config"
                    config={item.spec?.adminClient?.config}
                  />
                ),
              },
              { id: 'pods', section: <BridgePods bridge={item} /> },
              {
                id: 'conditions',
                section: <ConditionsSection resource={item?.jsonData} />,
              },
            ]
          : []
      }
    />
  );
}
