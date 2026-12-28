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
  DetailsGrid,
  EmptyContent,
  Link,
  Loader,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Application } from '../../resources/application';
import { ApplicationRevision } from '../../resources/applicationRevision';
import {
  APP_NAME_LABEL,
  getDefinitionNames,
  getPreviousRevision,
  getRevisionChanges,
  RevisionChange,
  RevisionFields,
} from '../../resources/revisionChanges';
import { getRevisionFields } from '../../resources/revisionContents';
import KubeVelaInstallGuard from '../common/KubeVelaInstallGuard';
import { SucceededLabel } from './RevisionsSection';

type RevisionComponent = NonNullable<
  NonNullable<NonNullable<RevisionFields['application']>['spec']>['components']
>[number];

interface DecodedFields {
  fields?: RevisionFields;
  error?: string;
}

function useRevisionFields(revision?: ApplicationRevision): DecodedFields | undefined {
  const jsonData = revision?.jsonData;
  const [state, setState] = useState<{ source?: object; result: DecodedFields }>();

  useEffect(() => {
    if (!jsonData) {
      return;
    }
    let cancelled = false;
    getRevisionFields(jsonData).then(
      fields => !cancelled && setState({ source: jsonData, result: { fields } }),
      (err: Error) => !cancelled && setState({ source: jsonData, result: { error: err.message } })
    );
    return () => {
      cancelled = true;
    };
  }, [jsonData]);

  return state && state.source === jsonData ? state.result : undefined;
}

function ComponentsSection(props: { fields: RevisionFields }) {
  const components = props.fields.application?.spec?.components ?? [];

  return (
    <SectionBox title="Components">
      <SimpleTable
        data={components}
        emptyMessage="This revision has no components."
        columns={[
          { label: 'Name', getter: (component: RevisionComponent) => component.name },
          { label: 'Type', getter: (component: RevisionComponent) => component.type },
          {
            label: 'Traits',
            getter: (component: RevisionComponent) =>
              (component.traits ?? []).map(trait => trait.type).join(', ') || '-',
          },
        ]}
      />
    </SectionBox>
  );
}

function ChangesSection(props: {
  fields: RevisionFields;
  previous?: ApplicationRevision;
  listed: boolean;
}) {
  const { fields, previous, listed } = props;
  const previousFields = useRevisionFields(previous);

  if (listed && !previous) {
    return (
      <SectionBox title="Changes">
        <EmptyContent>This is the oldest revision kept for this Application.</EmptyContent>
      </SectionBox>
    );
  }

  const changes = previousFields?.fields ? getRevisionChanges(previousFields.fields, fields) : null;

  return (
    <SectionBox title={previous ? `Changes since ${previous.metadata.name}` : 'Changes'}>
      <SimpleTable
        data={changes}
        errorMessage={previousFields?.error ?? null}
        emptyMessage="The Application spec is the same as in the previous revision."
        columns={[
          { label: 'Part', getter: (change: RevisionChange) => change.part },
          { label: 'Name', getter: (change: RevisionChange) => change.name },
          { label: 'Change', getter: (change: RevisionChange) => change.change },
          {
            label: 'Details',
            getter: (change: RevisionChange) => change.details.join(', ') || '-',
          },
        ]}
      />
    </SectionBox>
  );
}

function DefinitionsSection(props: { fields: RevisionFields }) {
  const groups = getDefinitionNames(props.fields);

  return (
    <SectionBox title="Definitions Used">
      <SimpleTable
        data={groups}
        emptyMessage="This revision has no definitions recorded."
        columns={[
          { label: 'Kind', getter: (group: (typeof groups)[number]) => group.kind },
          {
            label: 'Definitions',
            getter: (group: (typeof groups)[number]) => group.names.join(', '),
          },
        ]}
      />
    </SectionBox>
  );
}

function RevisionContents(props: { revision: ApplicationRevision }) {
  const { revision } = props;
  const decoded = useRevisionFields(revision);
  const appName = revision.metadata.labels?.[APP_NAME_LABEL] ?? '';
  const [revisions] = ApplicationRevision.useList({
    namespace: revision.metadata.namespace,
    labelSelector: `${APP_NAME_LABEL}=${appName}`,
  });
  const previous = revisions ? getPreviousRevision(revisions, revision.jsonData) : undefined;

  if (decoded?.error) {
    return (
      <SectionBox title="Contents">
        <EmptyContent>{`Could not read this revision: ${decoded.error}`}</EmptyContent>
      </SectionBox>
    );
  }
  if (!decoded?.fields) {
    return <Loader title="Reading revision" />;
  }

  return (
    <>
      <ChangesSection fields={decoded.fields} previous={previous} listed={!!revisions} />
      <ComponentsSection fields={decoded.fields} />
      <DefinitionsSection fields={decoded.fields} />
    </>
  );
}

export default function ApplicationRevisionDetail() {
  const { namespace, name } = useParams<{ namespace: string; name: string }>();

  return (
    <KubeVelaInstallGuard>
      <DetailsGrid
        resourceType={ApplicationRevision}
        namespace={namespace}
        name={name}
        withEvents
        extraInfo={(revision: ApplicationRevision | null) =>
          revision && [
            {
              name: 'Application',
              value: (
                <Link
                  routeName={Application.detailsRoute}
                  params={{
                    namespace: revision.metadata.namespace,
                    name: revision.metadata.labels?.[APP_NAME_LABEL] ?? '',
                  }}
                >
                  {revision.metadata.labels?.[APP_NAME_LABEL]}
                </Link>
              ),
              hide: !revision.metadata.labels?.[APP_NAME_LABEL],
            },
            { name: 'Revision', value: String(revision.revision), hide: !revision.revision },
            { name: 'Status', value: <SucceededLabel succeeded={revision.status.succeeded} /> },
            {
              name: 'Workflow',
              value: revision.status.workflow?.status,
              hide: !revision.status.workflow?.status,
            },
            {
              name: 'Publish Version',
              value: revision.publishVersion,
              hide: !revision.publishVersion,
            },
            {
              name: 'Stored As',
              value: `${revision.compressionType} compressed`,
              hide: !revision.compressionType,
            },
            {
              name: 'KubeVela Version',
              value: revision.kubevelaVersion,
              hide: !revision.kubevelaVersion,
            },
          ]
        }
        extraSections={(revision: ApplicationRevision | null) =>
          revision
            ? [
                {
                  id: 'kubevela-revision-contents',
                  section: <RevisionContents revision={revision} />,
                },
              ]
            : []
        }
      />
    </KubeVelaInstallGuard>
  );
}
