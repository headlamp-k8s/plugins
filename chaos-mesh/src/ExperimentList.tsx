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
import {
  EmptyContent,
  Loader,
  ResourceListView,
  SectionFilterHeader,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Alert, Box } from '@mui/material';
import { useSelector } from 'react-redux';
import { useDiscovery } from './discovery';
import { ListWarnings } from './ListWarnings';
import { Phase } from './Phase';
import { ExperimentResource, listRoute, useExperiments } from './resources';

export function ExperimentList() {
  const { t, ready, i18n } = useTranslation();
  const discovery = useDiscovery(K8s.useSelectedClusters());
  const namespaces = useSelector(
    (state: { filter: { namespaces: Set<string> } }) => state.filter.namespaces
  );
  const { items, loading, failures, stale } = useExperiments(discovery, [...namespaces]);

  if (!ready || (!discovery.installed && discovery.loading)) return <Loader title="" />;
  const warning = discovery.unavailable.length > 0 && (
    <Alert severity="warning">
      {t('Could not discover Chaos Mesh resources in {{clusters}}.', {
        clusters: discovery.unavailable.join(', '),
      })}
    </Alert>
  );
  if (!discovery.installed) {
    return (
      warning || (
        <EmptyContent>{t('No supported Chaos Mesh resources are installed.')}</EmptyContent>
      )
    );
  }
  return (
    <>
      {warning}
      <ListWarnings failures={failures} stale={stale} />
      <ResourceListView<ExperimentResource>
        key={i18n?.language}
        id={listRoute}
        title={<SectionFilterHeader title={t('Chaos Mesh experiments')} />}
        data={loading && !items.length ? null : items}
        enableRowActions={false}
        enableRowSelection={false}
        reflectInURL
        columns={[
          'name',
          'cluster',
          {
            id: 'kind',
            label: t('Kind'),
            getValue: item => item.kind,
            filterVariant: 'multi-select',
          },
          'namespace',
          {
            id: 'phase',
            label: t('Phase'),
            getValue: item => item.summary.phase,
            render: item => <Phase phase={item.summary.phase} />,
            filterVariant: 'multi-select',
          },
          { id: 'action', label: t('Action'), getValue: item => item.summary.action },
          {
            id: 'target',
            label: t('Target'),
            getValue: item => item.summary.targetSummary,
            render: item => (
              <Box sx={{ overflowWrap: 'anywhere' }}>{item.summary.targetSummary}</Box>
            ),
            gridTemplate: 'minmax(12rem, 2fr)',
          },
          { id: 'duration', label: t('Duration'), getValue: item => item.summary.duration },
          'age',
        ]}
      />
    </>
  );
}
