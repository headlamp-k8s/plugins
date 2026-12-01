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
  ForceReconciliationAction,
  ResumeAction,
  SuspendAction,
  SyncAction,
} from '../actions/index';
import Flux404 from '../checkflux';
import RemainingTimeDisplay from '../common/RemainingTimeDisplay';
import { AlertNotification, ProviderNotification, ReceiverNotification } from '../common/Resources';
import { ObjectEvents } from '../helpers/index';

export function Notification() {
  const { t } = useTranslation();
  const { namespace, pluralName, name } = useParams<{
    namespace: string;
    pluralName: string;
    name: string;
  }>();

  const resourceClass = (() => {
    switch (pluralName) {
      case 'alerts':
        return AlertNotification;
      case 'providers':
        return ProviderNotification;
      case 'receivers':
        return ReceiverNotification;
      default:
        return null;
    }
  })();

  if (!resourceClass) {
    return <Flux404 message={t('Unknown type {{pluralName}}', { pluralName })} />;
  }

  return (
    <>
      <NotificationDetails name={name} namespace={namespace} resourceClass={resourceClass} />
      <ObjectEvents name={name} namespace={namespace} resourceClass={resourceClass} />
    </>
  );
}

function NotificationDetails(props) {
  const { name, namespace, resourceClass } = props;
  const { t } = useTranslation();
  const [resource] = resourceClass.useGet(name, namespace);

  function prepareExtraInfo() {
    const extraInfo = [];
    extraInfo.push({
      name: t('Suspend'),
      value: resource?.jsonData.spec?.suspend ? t('True') : t('False'),
    });
    const interval = resource?.jsonData.spec?.interval;
    extraInfo.push({ name: t('Interval'), value: interval });
    if (!resource?.jsonData.spec?.suspend) {
      extraInfo.push({
        name: t('Next Reconciliation'),
        value: <RemainingTimeDisplay item={resource} />,
      });
    }
    return extraInfo;
  }
  return (
    <>
      <MainInfoSection
        resource={resource}
        extraInfo={prepareExtraInfo()}
        actions={[
          <SyncAction resource={resource} />,
          <SuspendAction resource={resource} />,
          <ResumeAction resource={resource} />,
          <ForceReconciliationAction resource={resource} />,
        ]}
      />
      <SectionBox title={t('Conditions')}>
        <ConditionsTable resource={resource?.jsonData} />
      </SectionBox>
    </>
  );
}
