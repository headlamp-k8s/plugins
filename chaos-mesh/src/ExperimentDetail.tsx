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
  DateLabel,
  DetailsGrid,
  EmptyContent,
  Link,
  Loader,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';
import { useDiscovery } from './discovery';
import { describeExperiment, ExperimentRecord } from './experiments';
import { Phase } from './Phase';
import { ExperimentResource, resources } from './resources';

function TargetRecords({ records, cluster }: { records: ExperimentRecord[]; cluster: string }) {
  const { t } = useTranslation();
  return (
    <SectionBox title={t('Targeted pods')}>
      <SimpleTable
        data={records}
        emptyMessage={t('The controller has not reported any target records.')}
        columns={[
          {
            label: t('Pod or container'),
            gridTemplate: 2,
            getter: ({ id, namespace, pod }: ExperimentRecord) =>
              pod && namespace ? (
                <Link routeName="pod" activeCluster={cluster} params={{ namespace, name: pod }}>
                  {id}
                </Link>
              ) : (
                id
              ),
          },
          { label: t('Current phase'), datum: 'phase' },
          { label: t('Injections'), getter: (r: ExperimentRecord) => r.injectedCount ?? '—' },
          { label: t('Recoveries'), getter: (r: ExperimentRecord) => r.recoveredCount ?? '—' },
          {
            label: t('Operations'),
            gridTemplate: 2,
            getter: (r: ExperimentRecord) =>
              r.events?.length ? (
                <Stack spacing={0.5}>
                  {r.events.map((event, index) => (
                    <Box key={index}>
                      <Typography
                        variant="body2"
                        component="span"
                        color={event.type === 'Failed' ? 'error' : 'inherit'}
                      >
                        {event.operation} · {event.type}
                      </Typography>{' '}
                      {event.timestamp && <DateLabel date={event.timestamp} />}
                      {event.message && (
                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                          {event.message}
                        </Typography>
                      )}
                    </Box>
                  ))}
                </Stack>
              ) : (
                '—'
              ),
          },
        ]}
      />
    </SectionBox>
  );
}

function RelatedEvents({ item }: { item: ExperimentResource }) {
  const { t } = useTranslation();
  // Names are reusable. Keep the history of a deleted experiment out of its replacement.
  const {
    items: events,
    error,
    watchErrors,
  } = K8s.event.default.useList({
    cluster: item.cluster,
    namespace: item.metadata.namespace,
    fieldSelector: `involvedObject.uid=${item.metadata.uid}`,
  });
  return (
    <SectionBox title={t('Events')}>
      {!!watchErrors?.length && (
        <Alert severity="warning">
          {t('Event updates are unavailable. Showing the last known events.')}
        </Alert>
      )}
      {error ? (
        <Alert severity="warning">
          {t('Could not list events for this experiment. Check access to events in its namespace.')}
        </Alert>
      ) : (
        <SimpleTable
          data={events}
          emptyMessage={t('No related events.')}
          columns={[
            { label: t('Type'), datum: 'type' },
            { label: t('Reason'), datum: 'reason' },
            { label: t('Message'), datum: 'message', gridTemplate: 3 },
            {
              label: t('Last seen'),
              getter: event => <DateLabel date={event.lastOccurrence} />,
              sort: event => event.lastOccurrence,
            },
          ]}
          defaultSortingColumn={-4}
        />
      )}
    </SectionBox>
  );
}

export function ExperimentDetail({ Resource }: { Resource: (typeof resources)[number] }) {
  const { t, ready } = useTranslation();
  const { namespace, name } = useParams<{ namespace: string; name: string }>();
  const cluster = K8s.useCluster();
  const discovery = useDiscovery(cluster ? [cluster] : []);
  if (!ready || discovery.loading) return <Loader title="" />;
  if (discovery.unavailable.length) {
    return (
      <Alert severity="warning">
        {t('Could not discover Chaos Mesh resources in {{clusters}}.', { clusters: cluster })}
      </Alert>
    );
  }
  if (!discovery.clustersFor(Resource.apiName).length) {
    return (
      <EmptyContent>
        {t('{{kind}} is not installed in this cluster.', { kind: Resource.kind })}
      </EmptyContent>
    );
  }
  return (
    <DetailsGrid
      key={JSON.stringify([cluster, namespace, name])}
      resourceType={Resource}
      namespace={namespace}
      name={name}
      noDefaultActions
      extraInfo={item => {
        if (!item) return [];
        // DetailsGrid may reuse an object from Headlamp's generic CRD
        // viewer. Only the Kubernetes payload is shared between both views.
        const { phase, action, duration, deadline, targets, workflow } =
          item.summary ?? describeExperiment(item.jsonData);
        const { spec, status } = item.jsonData;
        const entryNode = status?.entryNode;
        return [
          { name: t('Phase'), value: <Phase phase={phase} /> },
          { name: workflow ? t('Entry template') : t('Action'), value: action },
          {
            name: t('Entry node'),
            hide: !entryNode,
            value: entryNode && (
              <Link
                routeName="customresource"
                activeCluster={item.cluster}
                params={{ crd: 'workflownodes.chaos-mesh.org', namespace, crName: entryNode }}
              >
                {entryNode}
              </Link>
            ),
          },
          { name: t('Duration'), value: duration, hide: !!workflow && duration === '—' },
          { name: t('Deadline'), value: deadline, hide: !deadline },
          { name: t('Schedule'), value: spec.schedule, hide: !spec.schedule },
          { name: t('Scheduled kind'), value: spec.type, hide: !spec.schedule },
          {
            name: t('Last scheduled'),
            value: status?.time && <DateLabel date={status.time} />,
            hide: !status?.time,
          },
          {
            name: t('Started'),
            value: status?.startTime && <DateLabel date={status.startTime} />,
            hide: !status?.startTime,
          },
          {
            name: t('Finished'),
            value: status?.endTime && <DateLabel date={status.endTime} />,
            hide: !status?.endTime,
          },
          {
            name: t('Active experiments'),
            hide: !status?.active?.length,
            value: (
              <Stack alignItems="flex-start">
                {status?.active?.map(ref => {
                  const child = resources.find(r => r.kind === (ref.kind || spec.type));
                  const ns = ref.namespace || namespace;
                  if (!ref.name || !child || !discovery.clustersFor(child.apiName).length)
                    return ref.name;
                  return (
                    <Link
                      key={ns + '/' + ref.name}
                      routeName={child.detailsRoute}
                      activeCluster={item.cluster}
                      params={{ namespace: ns, name: ref.name }}
                    >
                      {ref.name}
                    </Link>
                  );
                })}
              </Stack>
            ),
          },
          ...targets.map(target => ({
            name: target.label,
            value: (
              <Box sx={{ overflowWrap: 'anywhere' }}>
                {target.remoteCluster && `${target.remoteCluster} / `}
                {target.summary}
                {target.mode && (
                  <Typography component="span" variant="body2" color="text.secondary">
                    {' · '}
                    {t('Mode')} {target.mode} {target.value}
                  </Typography>
                )}
              </Box>
            ),
          })),
        ];
      }}
      extraSections={item => {
        if (!item) return [];
        const { records, workflow } = item.summary ?? describeExperiment(item.jsonData);
        return [
          {
            id: 'chaos-mesh-records',
            section:
              item.kind !== 'Schedule' && item.kind !== 'Workflow' ? (
                <TargetRecords records={records} cluster={item.cluster} />
              ) : null,
          },
          {
            id: 'chaos-mesh-templates',
            section: workflow?.templates?.length ? (
              <SectionBox title={t('Workflow templates')}>
                <SimpleTable
                  data={workflow.templates}
                  columns={[
                    { label: t('Name'), datum: 'name' },
                    { label: t('Type'), datum: 'templateType' },
                    { label: t('Deadline'), getter: template => template.deadline || '—' },
                    {
                      label: t('Children'),
                      getter: template =>
                        [
                          ...(template.children ?? []),
                          ...(template.conditionalBranches ?? []).map(branch => branch.target),
                        ].join(', ') || '—',
                    },
                  ]}
                />
              </SectionBox>
            ) : null,
          },
          {
            id: 'chaos-mesh-events',
            section: item.metadata.uid ? <RelatedEvents item={item} /> : null,
          },
        ];
      }}
    />
  );
}
