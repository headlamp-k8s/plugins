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
  Link as HeadlampLink,
  MainInfoSection,
  SectionBox,
  Table,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import Editor from '@monaco-editor/react';
import React, { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import YAML from 'yaml';
import { ResumeAction, SuspendAction, SyncAction } from '../actions/index';
import Flux404 from '../checkflux';
import Link from '../common/Link';
import RemainingTimeDisplay from '../common/RemainingTimeDisplay';
import { ImagePolicy, ImageRepository, ImageUpdateAutomation } from '../common/Resources';
import StatusLabel from '../common/StatusLabel';
import { ObjectEvents } from '../helpers/index';

export function FluxImageAutomationDetailView() {
  const { t } = useTranslation();
  const { pluralName, namespace, name } = useParams<{
    pluralName: string;
    namespace: string;
    name: string;
  }>();

  const resourceClass = (() => {
    switch (pluralName) {
      case 'imagerepositories':
        return ImageRepository;
      case 'imagepolicies':
        return ImagePolicy;
      case 'imageupdateautomations':
        return ImageUpdateAutomation;
      default:
        return null;
    }
  })();

  if (!resourceClass) {
    return <Flux404 message={t('Unknown type {{pluralName}}', { pluralName })} />;
  }

  return (
    <>
      <CustomResourceDetails resourceClass={resourceClass} name={name} namespace={namespace} />
      <ObjectEvents name={name} namespace={namespace} resourceClass={resourceClass} />
    </>
  );
}

export interface ImageRepositoryRefResource {
  jsonData?: {
    metadata?: {
      name?: string;
      namespace?: string;
    } | null;
    spec?: {
      imageRepositoryRef?: {
        name?: string;
        namespace?: string;
      } | null;
    } | null;
  } | null;
  metadata?: {
    name?: string;
    namespace?: string;
  } | null;
}

function isValidRouteParam(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function imageRepositoryLink(resource?: ImageRepositoryRefResource | null): ReactNode {
  const ref = resource?.jsonData?.spec?.imageRepositoryRef;
  const repoName = ref?.name;
  const rawRefNamespace = ref?.namespace;
  const repoNamespace =
    rawRefNamespace === undefined || rawRefNamespace === null || rawRefNamespace === ''
      ? resource?.jsonData?.metadata?.namespace || resource?.metadata?.namespace
      : rawRefNamespace;

  if (isValidRouteParam(repoName) && isValidRouteParam(repoNamespace)) {
    return (
      <HeadlampLink
        routeName="image"
        params={{
          name: repoName,
          namespace: repoNamespace,
          pluralName: 'imagerepositories',
        }}
      >
        {repoName}
      </HeadlampLink>
    );
  }

  return isValidRouteParam(repoName) ? repoName : '-';
}

export function policyNameLink(name?: string, namespace?: string): ReactNode {
  if (isValidRouteParam(name) && isValidRouteParam(namespace)) {
    return (
      <HeadlampLink
        routeName="image"
        params={{
          name,
          namespace,
          pluralName: 'imagepolicies',
        }}
      >
        {name}
      </HeadlampLink>
    );
  }

  return isValidRouteParam(name) ? name : '-';
}

function CustomResourceDetails(props) {
  const { name, namespace, resourceClass } = props;
  const { t } = useTranslation();

  const themeName = localStorage.getItem('headlampThemePreference');

  const [resource] = resourceClass.useGet(name, namespace);

  function prepareExtraInfo() {
    if (!resource) {
      return [];
    }
    const extraInfo: Array<{ name: string; value: ReactNode }> = [
      {
        name: t('Status'),
        value: <StatusLabel item={resource} />,
      },
    ];

    if (resource.jsonData?.kind === 'ImageRepository') {
      extraInfo.push({
        name: t('Image'),
        value: resource.jsonData?.spec?.image ? <Link url={resource.jsonData.spec.image} /> : '-',
      });
      extraInfo.push({
        name: t('Provider'),
        value: resource.jsonData?.spec?.provider || t('None'),
      });
      extraInfo.push({
        name: t('Exclusion List'),
        value: resource.jsonData?.spec?.exclusionList
          ? resource.jsonData.spec.exclusionList.join(', ')
          : t('None'),
      });
      extraInfo.push({
        name: t('Canonical Image Name'),
        value: resource.jsonData?.status?.canonicalImageName || '-',
      });
    }

    if (resource.jsonData?.kind === 'ImagePolicy') {
      extraInfo.push({
        name: t('Image Repository'),
        value: imageRepositoryLink(resource),
      });
      extraInfo.push({
        name: t('Policy'),
        value: resource.jsonData?.spec?.policy && (
          <Editor
            theme={themeName === 'dark' ? 'vs-dark' : 'light'}
            language="yaml"
            value={YAML.stringify(resource.jsonData.spec.policy)}
            height={150}
            options={{
              // no lines
              lineNumbers: 'off',
            }}
          />
        ),
      });
    }

    if (resource.jsonData?.kind === 'ImageUpdateAutomation') {
      extraInfo.push({
        name: t('Git'),
        value: resource.jsonData?.spec?.git && (
          <Editor
            theme={themeName === 'dark' ? 'vs-dark' : 'light'}
            language="yaml"
            value={YAML.stringify(resource.jsonData.spec.git)}
            height={200}
            options={{
              // no lines
              lineNumbers: 'off',
            }}
          />
        ),
      });
    }

    if (resource.jsonData && resource.jsonData.kind !== 'ImagePolicy') {
      extraInfo.push({
        name: t('Suspend'),
        value: resource.jsonData.spec?.suspend ? t('True') : t('False'),
      });
      if (resource.jsonData.spec?.interval) {
        extraInfo.push({
          name: t('Interval'),
          value: resource.jsonData.spec.interval,
        });
      }

      if (!resource.jsonData.spec?.suspend) {
        extraInfo.push({
          name: t('Next Reconciliation'),
          value: <RemainingTimeDisplay item={resource} />,
        });
      }
    }
    return extraInfo;
  }

  return (
    <>
      <MainInfoSection
        resource={resource}
        extraInfo={prepareExtraInfo()}
        actions={
          resourceClass.pluralName === ImagePolicy.pluralName
            ? []
            : [
                <SyncAction resource={resource} />,
                <SuspendAction resource={resource} />,
                <ResumeAction resource={resource} />,
              ]
        }
      />
      {resourceClass.pluralName === ImageRepository.pluralName && (
        <TagList resource={resource?.jsonData} />
      )}
      {resourceClass.pluralName === ImageUpdateAutomation.pluralName && (
        <Policies resource={resource?.jsonData} />
      )}
      <SectionBox title={t('Conditions')}>
        <ConditionsTable resource={resource?.jsonData} />
      </SectionBox>
    </>
  );
}

function TagList(props: { resource }) {
  const { resource } = props;
  const { t } = useTranslation();

  return (
    <SectionBox title={t('Tag List')}>
      <p>
        {t('{{count}} fetched tags', {
          count: resource?.status?.lastScanResult?.tagCount ?? 0,
        })}
      </p>
      <Table
        data={resource?.status?.lastScanResult?.latestTags}
        columns={[
          {
            header: t('Tag'),
            accessorFn: item => item,
          },
        ]}
      />
    </SectionBox>
  );
}

function Policies(props: { resource }) {
  const { resource } = props;
  const { t } = useTranslation();

  const policies: Array<[string, { name?: string; tag?: string } | null | undefined]> =
    Object.entries(resource?.status?.observedPolicies || {});

  return (
    <SectionBox title={t('Policies')}>
      <Table
        data={policies}
        columns={[
          {
            header: t('Policy'),
            accessorFn: item => item[0],
            Cell: ({ cell }) => policyNameLink(cell.getValue(), resource?.metadata?.namespace),
          },
          {
            header: t('Image'),
            accessorFn: item => item[1]?.name,
          },
          {
            header: t('Tag'),
            accessorFn: item => item[1]?.tag,
          },
        ]}
      />
    </SectionBox>
  );
}
