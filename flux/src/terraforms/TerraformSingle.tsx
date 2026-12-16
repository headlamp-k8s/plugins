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
  ConditionsTable,
  MainInfoSection,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import React from 'react';
import { useParams } from 'react-router-dom';
import {
  ResumeAction,
  SuspendAction,
  SyncWithoutSourceAction,
  SyncWithSourceAction,
} from '../actions/index';
import { Terraform } from '../common/Resources';
import StatusLabel from '../common/StatusLabel';
import { ObjectEvents } from '../helpers/index';

export function TerraformDetailView(props: { name?: string; namespace?: string }) {
  const params = useParams<{ namespace: string; name: string }>();
  const { name = params.name, namespace = params.namespace } = props;
  const { t } = useTranslation();
  const [cr] = Terraform.useGet(name, namespace);

  function prepareExtraInfo() {
    if (!cr) return [];
    return [
      { name: t('Status'), value: <StatusLabel item={cr} /> },
      { name: t('Source'), value: cr?.jsonData?.spec?.sourceRef?.name },
      { name: t('Path'), value: cr?.jsonData?.spec?.path },
      { name: t('Workspace'), value: cr?.jsonData?.spec?.workspace },
      { name: t('Interval'), value: cr?.jsonData?.spec?.interval },
      { name: t('Suspend'), value: cr?.jsonData?.spec?.suspend ? t('True') : t('False') },
    ];
  }

  function prepareActions() {
    if (!cr) return [];
    return [
      <SyncWithSourceAction key="sync" resource={cr} />,
      <SyncWithoutSourceAction key="sync-without-source" resource={cr} />,
      <SuspendAction key="suspend" resource={cr} />,
      <ResumeAction key="resume" resource={cr} />,
    ];
  }

  return (
    <>
      {cr && (
        <MainInfoSection resource={cr} extraInfo={prepareExtraInfo()} actions={prepareActions()} />
      )}
      <SectionBox title={t('Conditions')}>
        <ConditionsTable resource={cr?.jsonData} />
      </SectionBox>
      <ObjectEvents name={name} namespace={namespace} resourceClass={Terraform} />
    </>
  );
}
