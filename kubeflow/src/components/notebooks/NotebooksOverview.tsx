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
import { SectionBox, SimpleTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import React from 'react';
import { useApiGroupInstalled } from '../../hooks/useKubeflowCheck';
import { NotebookClass } from '../../resources/notebook';
import { PodDefaultClass } from '../../resources/podDefault';
import { ProfileClass } from '../../resources/profile';
import { NotebookStatusBadge } from '../common/NotebookStatusBadge';
import { NotebookTypeBadge } from '../common/NotebookTypeBadge';
import {
  aggregateNotebookResources,
  describeResourceError,
  getNotebookStatus,
} from '../common/notebookUtils';

function NotebooksOverviewPageContent() {
  const { t } = useTranslation();
  const [notebooks, notebooksError] = NotebookClass.useList();
  const [profiles, profilesError] = ProfileClass.useList();
  const [podDefaults, podDefaultsError] = PodDefaultClass.useList();

  const isLoading =
    (notebooks === null && !notebooksError) ||
    (profiles === null && !profilesError) ||
    (podDefaults === null && !podDefaultsError);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
        <Typography sx={{ ml: 2 }}>{t('Loading Notebooks Dashboard...')}</Typography>
      </Box>
    );
  }

  const notebooksList = notebooks || [];
  const profilesList = profiles || [];
  const podDefaultsList = podDefaults || [];

  const runningCount = notebooksList.filter(nb => {
    const { label } = getNotebookStatus(nb?.jsonData);
    return label === 'Running';
  }).length;

  const pendingCount = notebooksList.filter(nb => {
    const { label, status } = getNotebookStatus(nb?.jsonData);
    return label === 'Pending' || label === 'Waiting' || (!status && label !== 'Running');
  }).length;

  const failedCount = notebooksList.filter(nb => {
    const { status } = getNotebookStatus(nb?.jsonData);
    return status === 'error';
  }).length;

  // Aggregate resource requests across all notebooks
  const totalResources = aggregateNotebookResources(notebooksList);

  const notebookAvailability = describeResourceError(notebooksError);
  const profileAvailability = describeResourceError(profilesError);
  const podDefaultsAvailability = describeResourceError(podDefaultsError);
  const hasListErrors = Boolean(
    notebookAvailability || profileAvailability || podDefaultsAvailability
  );

  // Get unique namespaces
  const namespaces = [
    ...new Set(
      notebooksList
        .map((nb: any) => nb?.jsonData?.metadata?.namespace)
        .filter((ns): ns is string => !!ns)
    ),
  ];
  const namespaceRows = namespaces.map(namespace => ({ namespace }));

  // Get unique images
  const images = [
    ...new Set(
      notebooksList
        .map((nb: any) => {
          const containers = nb?.jsonData?.spec?.template?.spec?.containers || [];
          return containers[0]?.image;
        })
        .filter((image): image is string => !!image)
    ),
  ];
  const imageRows = images.map(image => ({ image }));

  const summaryCards = [
    {
      title: t('Notebook Servers'),
      value: notebookAvailability ?? notebooksList.length,
      icon: 'mdi:notebook-outline',
      subtitle: notebookAvailability
        ? t('Notebook data unavailable')
        : t('{{running}} running, {{pending}} pending{{failed}}', {
            running: runningCount,
            pending: pendingCount,
            failed: failedCount > 0 ? t(', {{count}} failed', { count: failedCount }) : '',
          }),
      color: '', // Default Headlamp color is derived from theme by leaving empty or using specific palette
    },
    {
      title: t('Profiles'),
      value: profileAvailability ?? profilesList.length,
      icon: 'mdi:account-group',
      subtitle: profileAvailability
        ? t('Profiles data unavailable')
        : t('{{count}} tenant(s) configured', { count: profilesList.length }),
      color: '',
    },
    {
      title: t('PodDefaults'),
      value: podDefaultsAvailability ?? podDefaultsList.length,
      icon: 'mdi:puzzle',
      subtitle: podDefaultsAvailability
        ? t('PodDefaults data unavailable')
        : t('{{count}} injection rule(s)', { count: podDefaultsList.length }),
      color: '',
    },
    {
      title: t('Total CPU Requested'),
      value: notebookAvailability ?? `${totalResources.cpu.toFixed(1)}`,
      icon: 'mdi:cpu-64-bit',
      subtitle: notebookAvailability
        ? t('Notebook resource totals unavailable')
        : t('{{memory}} Gi memory, {{gpu}} GPUs', {
            memory: totalResources.memory.toFixed(1),
            gpu: totalResources.gpu,
          }),
      color: '',
    },
  ];

  return (
    <Box sx={{ padding: '24px 16px', pt: '32px' }}>
      <Typography variant="h1" sx={{ fontSize: '1.87rem', fontWeight: 700, mb: 1 }}>
        {t('Notebooks Dashboard')}
      </Typography>
      <Typography variant="body1" sx={{ color: 'text.secondary', fontStyle: 'italic', mb: 4 }}>
        {t('Notebook servers, profiles, and PodDefaults overview')}
      </Typography>

      {hasListErrors && (
        <Alert severity="warning" sx={{ mb: 4, borderRadius: '4px' }}>
          {t(
            'Some Kubeflow resources could not be listed. Cards marked as Not installed, Not authorized, or Unavailable reflect the current access state.'
          )}
        </Alert>
      )}

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 6 }}>
        {summaryCards.map(card => (
          <Grid item xs={12} sm={6} md={3} key={card.title}>
            <Card variant="outlined" sx={{ borderRadius: '4px' }}>
              <CardContent
                sx={{ py: 3, display: 'flex', flexDirection: 'column', alignItems: 'center' }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    mb: 1,
                    color: card.color,
                  }}
                >
                  <Icon
                    icon={card.icon}
                    width="28"
                    height="28"
                    style={{ marginRight: '8px' }}
                    aria-hidden="true"
                  />
                  <Typography
                    variant="subtitle2"
                    sx={{ fontWeight: 'bold', textTransform: 'uppercase' }}
                  >
                    {card.title}
                  </Typography>
                </Box>
                <Typography variant="h3" sx={{ fontWeight: 800, fontSize: '2.5rem' }}>
                  {card.value}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {card.subtitle}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {notebookAvailability ? (
        <Alert severity="info" variant="outlined" sx={{ mb: 4 }}>
          {t(
            'Notebook data is {{availability}} so the notebook table, namespace distribution, and image breakdown are hidden.',
            {
              availability: notebookAvailability,
            }
          )}
        </Alert>
      ) : (
        <>
          {/* Recent Notebooks Table */}
          {notebooksList.length > 0 && (
            <Box sx={{ mb: 4 }}>
              <SectionBox title={t('All Notebook Servers')}>
                <SimpleTable
                  columns={[
                    {
                      label: t('Name'),
                      getter: (item: any) => item?.jsonData?.metadata?.name || '-',
                    },
                    {
                      label: t('Namespace'),
                      getter: (item: any) => item?.jsonData?.metadata?.namespace || '-',
                    },
                    {
                      label: t('Type'),
                      getter: (item: any) => {
                        const containers = item?.jsonData?.spec?.template?.spec?.containers || [];
                        const image = containers[0]?.image || '-';
                        return <NotebookTypeBadge image={image} />;
                      },
                    },
                    {
                      label: t('Image'),
                      getter: (item: any) => {
                        const containers = item?.jsonData?.spec?.template?.spec?.containers || [];
                        const image = containers[0]?.image || '-';
                        const parts = image.split('/');
                        const shortImage = parts[parts.length - 1];
                        return (
                          <Box display="inline">
                            <Typography
                              component="span"
                              sx={{ fontFamily: 'monospace', fontSize: '0.85em' }}
                            >
                              {shortImage}
                            </Typography>
                          </Box>
                        );
                      },
                    },
                    {
                      label: t('Status'),
                      getter: (item: any) => <NotebookStatusBadge jsonData={item?.jsonData} />,
                    },
                  ]}
                  data={notebooksList}
                  emptyMessage={t('No notebook servers found.')}
                />
              </SectionBox>
            </Box>
          )}

          {/* Namespace Distribution */}
          {namespaceRows.length > 0 &&
            (() => {
              const { countsByNamespace, countsByImage } = notebooksList.reduce(
                (
                  acc: {
                    countsByNamespace: Record<string, number>;
                    countsByImage: Record<string, number>;
                  },
                  nb: any
                ) => {
                  const namespace = nb?.jsonData?.metadata?.namespace;
                  if (namespace) {
                    acc.countsByNamespace[namespace] = (acc.countsByNamespace[namespace] || 0) + 1;
                  }
                  const containers = nb?.jsonData?.spec?.template?.spec?.containers || [];
                  const image = containers[0]?.image;
                  if (image) {
                    acc.countsByImage[image] = (acc.countsByImage[image] || 0) + 1;
                  }
                  return acc;
                },
                {
                  countsByNamespace: {},
                  countsByImage: {},
                }
              );
              return (
                <Grid container spacing={3}>
                  <Grid item xs={12} md={6}>
                    <SectionBox title={t('Notebooks by Namespace')}>
                      <SimpleTable
                        columns={[
                          {
                            label: t('Namespace'),
                            getter: (row: { namespace: string }) => row.namespace,
                          },
                          {
                            label: t('Count'),
                            getter: (row: { namespace: string }) =>
                              countsByNamespace[row.namespace] ?? 0,
                          },
                        ]}
                        data={namespaceRows}
                        emptyMessage={t('No namespaces found.')}
                      />
                    </SectionBox>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <SectionBox title={t('Images in Use')}>
                      <SimpleTable
                        columns={[
                          {
                            label: t('Image'),
                            getter: (row: { image: string }) => {
                              const parts = row.image.split('/');
                              return parts[parts.length - 1];
                            },
                          },
                          {
                            label: t('Used By'),
                            getter: (row: { image: string }) => countsByImage[row.image] ?? 0,
                          },
                        ]}
                        data={imageRows}
                        emptyMessage={t('No images found.')}
                      />
                    </SectionBox>
                  </Grid>
                </Grid>
              );
            })()}
        </>
      )}
    </Box>
  );
}

export function NotebooksOverview() {
  const { t } = useTranslation();
  const { isInstalled: notebooksApiInstalled, isCheckLoading: notebooksApiLoading } =
    useApiGroupInstalled('/apis/kubeflow.org/v1');

  const isLoading = notebooksApiLoading;

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
        <Typography sx={{ ml: 2 }}>
          {t('Checking cluster capabilities for Notebooks...')}
        </Typography>
      </Box>
    );
  }

  if (!notebooksApiInstalled) {
    return (
      <Box sx={{ padding: '24px 16px', pt: '32px' }}>
        <Typography variant="h1" sx={{ fontSize: '1.87rem', fontWeight: 700, mb: 1 }}>
          {t('Notebooks Dashboard')}
        </Typography>
        <Alert severity="warning" sx={{ mt: 2, borderRadius: '4px' }}>
          {t('Required Kubeflow Notebooks API group is not detected on this cluster.')}
        </Alert>
      </Box>
    );
  }

  return <NotebooksOverviewPageContent />;
}
