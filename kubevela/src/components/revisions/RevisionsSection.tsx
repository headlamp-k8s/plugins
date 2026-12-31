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
  SectionBox,
  SimpleTable,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Application } from '../../resources/application';
import { ApplicationRevision } from '../../resources/applicationRevision';
import { APP_NAME_LABEL, getRevisionsOfApplication } from '../../resources/revisionChanges';

/**
 * Shows whether a revision was applied successfully.
 *
 * @param props.succeeded - The revision's `status.succeeded`.
 * @returns A "Succeeded" or "Not succeeded" label.
 */
export function SucceededLabel(props: { succeeded?: boolean }) {
  return (
    <StatusLabel status={props.succeeded ? 'success' : 'warning'}>
      {props.succeeded ? 'Succeeded' : 'Not succeeded'}
    </StatusLabel>
  );
}

/**
 * The Revisions section of the Application details page: the revisions
 * KubeVela keeps for the Application, newest first, with the latest one
 * marked.
 *
 * @param props.app - The Application.
 * @returns The section.
 */
export default function RevisionsSection(props: { app: Application }) {
  const { app } = props;
  const [revisions, error] = ApplicationRevision.useList({
    namespace: app.metadata.namespace,
    labelSelector: `${APP_NAME_LABEL}=${app.metadata.name}`,
  });
  const latest = app.status.latestRevision?.name;
  const rows = getRevisionsOfApplication(revisions ?? [], app.metadata.name);

  return (
    <SectionBox title="Revisions">
      <SimpleTable
        data={rows}
        errorMessage={error ? error.message : null}
        emptyMessage="This Application has no revisions yet."
        columns={[
          {
            label: 'Revision',
            getter: (revision: ApplicationRevision) => (
              <>
                <Link kubeObject={revision}>{revision.metadata.name}</Link>
                {revision.metadata.name === latest ? ' (latest)' : ''}
              </>
            ),
          },
          {
            label: 'Status',
            getter: (revision: ApplicationRevision) => (
              <SucceededLabel succeeded={revision.status.succeeded} />
            ),
          },
          {
            label: 'Workflow',
            getter: (revision: ApplicationRevision) => revision.status.workflow?.status ?? '-',
          },
          {
            label: 'Publish Version',
            getter: (revision: ApplicationRevision) => revision.publishVersion || '-',
          },
          {
            label: 'Created',
            getter: (revision: ApplicationRevision) =>
              new Date(revision.metadata.creationTimestamp).toLocaleString(),
          },
        ]}
      />
    </SectionBox>
  );
}
