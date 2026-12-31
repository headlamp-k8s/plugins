/*
 * Copyright 2025 The Headlamp Authors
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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Link, SectionBox, Table } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { CircularProgress, Typography } from '@mui/material';
import { RadiusStatusLabel } from '../components/RadiusStatusLabel';
import { useRadiusApplications } from '../models/radius';

interface ApplicationTableData {
  /** Full Radius resource ID of the application. */
  id: string;
  name: string;
  namespace: string;
  environment: string;
  /** Full Radius resource ID of the application's environment. */
  environmentId: string;
  provisioningState: string;
  created: string;
}

/**
 * Applications component displays a list of all Radius applications
 */
export default function Applications() {
  const { t } = useTranslation();
  const [applications, error, loading] = useRadiusApplications();

  // Show loading state
  if (loading) {
    return (
      <SectionBox
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '400px',
        }}
      >
        <CircularProgress />
      </SectionBox>
    );
  }

  // Show error state
  if (error) {
    return (
      <SectionBox>
        <Typography color="error" variant="h6">
          {t('Error loading applications')}
        </Typography>
        <Typography color="error">{error.message}</Typography>
      </SectionBox>
    );
  }

  const tableData: ApplicationTableData[] = (applications || []).map(app => {
    const namespace = app.properties.status?.compute?.namespace || t('N/A');
    const environment = app.properties.environment?.split('/').pop() || t('N/A');
    const provisioningState = app.properties.provisioningState || 'Unknown';
    const created = app.systemData?.createdAt
      ? new Date(app.systemData.createdAt).toLocaleDateString()
      : t('N/A');

    return {
      id: app.id,
      name: app.name,
      namespace,
      environment,
      environmentId: app.properties.environment ?? '',
      provisioningState,
      created,
    };
  });

  return (
    <SectionBox title={t('Applications ({{count}})', { count: tableData.length })}>
      <Table
        data={tableData}
        columns={[
          {
            header: t('Name'),
            accessorKey: 'name',
            gridTemplate: 'auto',
            Cell: ({ row }: { row: { original: ApplicationTableData } }) => {
              const appName = row.original.name;
              return (
                <Link
                  routeName="application-detail"
                  params={{ applicationId: encodeURIComponent(row.original.id) }}
                >
                  {appName}
                </Link>
              );
            },
          },
          {
            header: t('Namespace'),
            accessorKey: 'namespace',
          },
          {
            header: t('Environment'),
            accessorKey: 'environment',
            Cell: ({ row }: { row: { original: ApplicationTableData } }) => {
              const environmentName = row.original.environment;
              return environmentName === t('N/A') ? (
                <Typography>{environmentName}</Typography>
              ) : (
                <Link
                  routeName="environment-detail"
                  params={{ environmentId: encodeURIComponent(row.original.environmentId) }}
                >
                  {environmentName}
                </Link>
              );
            },
          },
          {
            header: t('Provisioning State'),
            accessorKey: 'provisioningState',
            accessorFn: (item: ApplicationTableData) => {
              return <RadiusStatusLabel status={item.provisioningState} />;
            },
          },
          {
            header: t('Created'),
            accessorKey: 'created',
          },
        ]}
      />
    </SectionBox>
  );
}
