/*
 * Copyright 2026 The Kubernetes Authors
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

import { K8s, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Link, SectionBox, SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Alert, Typography } from '@mui/material';
import { useDiscovery } from './discovery';
import { matchWorkload, ownedPods } from './matching';
import { Phase } from './Phase';
import { useExperiments } from './resources';

type Resource = K8s.cluster.KubeObject;

function useControllerPods(resource: Resource, enabled: boolean) {
  const { cluster, kind, metadata } = resource;
  const controller = enabled && ['Deployment', 'StatefulSet'].includes(kind);
  const selector = resource.jsonData.spec?.selector;
  // Match Headlamp's owned-pod query so it can share the existing watch.
  const scope = {
    namespace: metadata.namespace,
    labelSelector: controller && selector ? K8s.labelSelectorToQuery(selector) : undefined,
  };
  const pods = K8s.ResourceClasses.Pod.useList({
    ...scope,
    clusters: controller ? [cluster] : [],
  });
  const sets = K8s.ResourceClasses.ReplicaSet.useList({
    ...scope,
    clusters: controller && kind === 'Deployment' ? [cluster] : [],
  });
  return {
    children: ownedPods(
      resource.jsonData,
      (pods.items ?? []).map(p => p.jsonData),
      sets.items ?? []
    ),
    incomplete: pods.isError || sets.isError,
    loading: pods.isLoading || sets.isLoading,
  };
}

export function WorkloadExperiments({ resource }: { resource: Resource }) {
  const { t } = useTranslation();
  const discovery = useDiscovery([resource.cluster]);
  // An experiment can select a namespace other than its own. Search the
  // resource's cluster, independent of the current list-page namespace filter.
  const { items, failures, loading } = useExperiments(discovery);
  const {
    children,
    incomplete,
    loading: loadingPods,
  } = useControllerPods(resource, items.length > 0);
  if (!discovery.installed) return null;

  const rows = items.flatMap(item => {
    const match = matchWorkload(item.jsonData, resource.jsonData, children);
    if (!match) return [];
    return [
      {
        name: <Link kubeObject={item} />,
        kind: item.kind,
        namespace: item.metadata.namespace,
        phase: <Phase phase={item.summary.phase} />,
        match: match === 'Recorded' ? t('Target record') : t('Selector match'),
        action: item.summary.action,
      },
    ];
  });

  return (
    <SectionBox title={t('Chaos Mesh experiments')}>
      {!!failures.length && (
        <Alert severity="warning">
          {t('Some experiments could not be listed. Check access to {{resources}}.', {
            resources: failures.join(', '),
          })}
        </Alert>
      )}
      {incomplete && (
        <Alert severity="warning">
          {t('Could not verify all pod owners. Some targeted pods may be missing.')}
        </Alert>
      )}
      {rows.length > 0 && (
        <Typography color="text.secondary" variant="body2" sx={{ mb: 1 }}>
          {t(
            'A selector match identifies a candidate. Open the experiment to check which pods received the fault.'
          )}
        </Typography>
      )}
      <SimpleTable
        data={loading || loadingPods ? null : rows}
        emptyMessage={
          failures.length || incomplete
            ? t('No matches in the available results.')
            : t('No matching experiments.')
        }
        columns={[
          { label: t('Name'), datum: 'name' },
          { label: t('Kind'), datum: 'kind' },
          { label: t('Namespace'), datum: 'namespace' },
          { label: t('Phase'), datum: 'phase' },
          { label: t('Action'), datum: 'action' },
          { label: t('Match'), datum: 'match' },
        ]}
      />
    </SectionBox>
  );
}
