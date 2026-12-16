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

import { Icon } from '@iconify/react';
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  ConditionsTable,
  DetailsGrid,
  NameValueTable,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Box } from '@mui/material';
import { useParams } from 'react-router-dom';
import { ProfileClass } from '../../resources/profile';
import { ProfileStatusBadge } from '../common/ProfileStatusBadge';
import { SectionPage } from '../common/SectionPage';

export function ProfilesDetail(props: { name?: string; node?: any }) {
  const { t } = useTranslation();
  const params = useParams<{ name: string }>();
  const { name = params.name || props.node?.kubeObject?.metadata?.name } = props;

  return (
    <SectionPage title={t('Profile Detail')} apiPath="/apis/kubeflow.org/v1">
      <DetailsGrid
        resourceType={ProfileClass}
        name={name}
        withEvents
        extraInfo={item =>
          item && [
            {
              name: t('Owner Kind'),
              value: item?.jsonData?.spec?.owner?.kind || '-',
            },
            {
              name: t('Owner Name'),
              value: (() => {
                const owner = item?.jsonData?.spec?.owner;
                if (!owner) return '-';
                const icon =
                  owner.kind === 'User'
                    ? 'mdi:account'
                    : owner.kind === 'Group'
                    ? 'mdi:account-group'
                    : 'mdi:account-question';
                return (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Icon icon={icon} width="16" height="16" />
                    {owner.name || '-'}
                  </Box>
                );
              })(),
            },
            {
              name: t('Status'),
              value: <ProfileStatusBadge jsonData={item?.jsonData} />,
            },
          ]
        }
        extraSections={item =>
          item && [
            {
              id: 'resource-quota',
              section: (() => {
                const hard = item?.jsonData?.spec?.resourceQuotaSpec?.hard;
                if (!hard) return null;
                return (
                  <SectionBox title={t('Resource Quota')}>
                    <NameValueTable
                      rows={Object.entries(hard).map(([key, val]) => ({
                        name: key,
                        value: String(val),
                      }))}
                    />
                  </SectionBox>
                );
              })(),
            },
            {
              id: 'plugins',
              section: (() => {
                const plugins = item?.jsonData?.spec?.plugins || [];
                if (plugins.length === 0) return null;
                return (
                  <SectionBox title={t('Plugins')}>
                    <NameValueTable
                      rows={plugins.map((p: any, i: number) => ({
                        name: t('Plugin {{index}} ({{kind}})', {
                          index: i + 1,
                          kind: p.kind || t('Unknown'),
                        }),
                        value: (
                          <Box
                            sx={{
                              fontFamily: 'monospace',
                              whiteSpace: 'pre-wrap',
                              backgroundColor: 'action.hover',
                              p: 1,
                              borderRadius: 1,
                            }}
                          >
                            {JSON.stringify(p.spec || {}, null, 2)}
                          </Box>
                        ),
                      }))}
                    />
                  </SectionBox>
                );
              })(),
            },
            {
              id: 'conditions',
              section: (() => {
                const conditions = item?.jsonData?.status?.conditions || [];
                if (conditions.length === 0) return null;
                return (
                  <SectionBox title={t('Conditions')}>
                    <ConditionsTable resource={item.jsonData} />
                  </SectionBox>
                );
              })(),
            },
          ]
        }
      />
    </SectionPage>
  );
}
