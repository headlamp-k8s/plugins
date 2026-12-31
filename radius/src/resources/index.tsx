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
import { Box, CircularProgress, Typography } from '@mui/material';
import { RadiusStatusLabel } from '../components/RadiusStatusLabel';
import { UCPResource, useRadiusApplications, useRadiusResources } from '../models/radius';

interface ResourceTableData {
  id: string;
  name: string;
  resourceGroup: string;
  type: string;
  application: string;
  /** Full Radius resource ID of the resource's application. */
  applicationId: string;
  environment: string;
  /** Full Radius resource ID of the resource's environment. */
  environmentId: string;
  provisioningState: string;
}

/**
 * Resources component displays a list of all Radius resources
 */
export default function Resources() {
  const { t } = useTranslation();
  const [resources, resError, resLoading] = useRadiusResources();
  const [applications, appError, appLoading] = useRadiusApplications();

  const loading = resLoading || appLoading;
  const error = resError || appError;

  // Show loading state
  if (loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '400px',
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  // Show error state
  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error" variant="h6">
          {t('Error loading resources')}
        </Typography>
        <Typography color="error">{error.message}</Typography>
      </Box>
    );
  }

  // Create a map of application ID to environment ID for lookup
  const appToEnvMap = new Map<string, string>();
  (applications || []).forEach(app => {
    if (app.properties.environment) {
      appToEnvMap.set(app.id.toLowerCase(), app.properties.environment);
    }
  });

  // Transform resources for table display
  const tableData: ResourceTableData[] = (resources || []).map((resource: UCPResource) => {
    // Extract resource group from the resource ID
    // ID format: /planes/radius/local/resourceGroups/{resourceGroup}/providers/...
    const idParts = resource.id.split('/');
    const rgIndex = idParts.indexOf('resourceGroups');
    const resourceGroup =
      rgIndex >= 0 && rgIndex + 1 < idParts.length ? idParts[rgIndex + 1] : 'N/A';

    const applicationId = resource.properties.application ?? '';
    const application = applicationId.split('/').pop() || 'N/A';

    const environmentId =
      resource.properties.environment || appToEnvMap.get(applicationId.toLowerCase()) || '';
    const environment = environmentId.split('/').pop() || 'N/A';

    const provisioningState = resource.properties.provisioningState || 'Unknown';

    return {
      id: resource.id,
      name: resource.name,
      resourceGroup,
      type: resource.type,
      application,
      applicationId,
      environment,
      environmentId,
      provisioningState,
    };
  });

  return (
    <SectionBox title={t('Resources ({{count}})', { count: tableData.length })}>
      <Table
        data={tableData}
        columns={[
          {
            header: t('Resource Name'),
            accessorKey: 'name',
            gridTemplate: 'auto',
            Cell: ({ row }: { row: { original: ResourceTableData } }) => {
              const resourceId = encodeURIComponent(row.original.id);
              return (
                <Link routeName="resource-detail" params={{ resourceId }}>
                  {row.original.name}
                </Link>
              );
            },
          },
          {
            header: t('Resource Group'),
            accessorKey: 'resourceGroup',
            Cell: ({ row }: { row: { original: ResourceTableData } }) =>
              row.original.resourceGroup === 'N/A' ? t('N/A') : row.original.resourceGroup,
          },
          {
            header: t('Type'),
            accessorKey: 'type',
          },
          {
            header: t('Application'),
            accessorKey: 'application',
            Cell: ({ row }: { row: { original: ResourceTableData } }) => {
              const appName = row.original.application;
              if (appName === 'N/A' || appName === '-') {
                return (
                  <Typography variant="body2">{appName === 'N/A' ? t('N/A') : appName}</Typography>
                );
              }
              return (
                <Link
                  routeName="application-detail"
                  params={{ applicationId: encodeURIComponent(row.original.applicationId) }}
                >
                  {appName}
                </Link>
              );
            },
          },
          {
            header: t('Environment'),
            accessorKey: 'environment',
            Cell: ({ row }: { row: { original: ResourceTableData } }) => {
              const envName = row.original.environment;
              if (envName === 'N/A' || envName === '-') {
                return (
                  <Typography variant="body2">{envName === 'N/A' ? t('N/A') : envName}</Typography>
                );
              }
              return (
                <Link
                  routeName="environment-detail"
                  params={{ environmentId: encodeURIComponent(row.original.environmentId) }}
                >
                  {envName}
                </Link>
              );
            },
          },
          {
            header: t('Status'),
            accessorKey: 'provisioningState',
            accessorFn: (item: ResourceTableData) => {
              return <RadiusStatusLabel status={item.provisioningState} />;
            },
          },
        ]}
      />
    </SectionBox>
  );
}
