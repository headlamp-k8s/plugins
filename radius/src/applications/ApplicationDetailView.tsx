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
import { Icon } from '@iconify/react';
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Link, SectionBox, Table } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Button, Chip, CircularProgress, Grid, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';
import { translateRadiusStatus } from '../components/RadiusStatusLabel';
import {
  isSameResourceId,
  UCPApplication,
  UCPResource,
  useApplicationResources,
  useRadiusApplications,
} from '../models/radius';

interface RouteParams {
  applicationId: string;
  [key: string]: string | undefined;
}

interface ApplicationResourceCellProps {
  readonly row: {
    readonly original: UCPResource;
  };
}

/**
 * Application Detail View Component
 * Shows detailed information about a specific Radius application
 */
export default function ApplicationDetailView() {
  const { t } = useTranslation();
  const { applicationId } = useParams<RouteParams>();
  const [applications, error, loading] = useRadiusApplications();
  const decodedApplicationId = applicationId ? decodeURIComponent(applicationId) : '';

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
      <SectionBox sx={{ p: 3 }}>
        <Typography color="error" variant="h6">
          {t('Error loading application')}
        </Typography>
        <Typography color="error">{error.message}</Typography>
      </SectionBox>
    );
  }

  // Find the selected application
  const application: UCPApplication | undefined = applications?.find(app =>
    isSameResourceId(app.id, decodedApplicationId)
  );

  // Application not found
  if (!application) {
    return (
      <SectionBox sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          {t('Application Not Found')}
        </Typography>
        <Typography color="textSecondary" gutterBottom>
          {t('The application "{{name}}" could not be found.', {
            name: decodedApplicationId.split('/').pop(),
          })}
        </Typography>
        <Button
          onClick={() => window.history.back()}
          startIcon={<Icon icon="mdi:arrow-left" />}
          sx={{ mt: 2 }}
        >
          {t('Back')}
        </Button>
      </SectionBox>
    );
  }

  const environmentName = application.properties.environment?.split('/').pop() || 'N/A';

  return <ApplicationContent application={application} environmentName={environmentName} />;
}

/**
 * Displays the detailed content view for a Radius application.
 *
 * This separation lets ApplicationDetailView handle routing, loading, error,
 * and "application not found" states before rendering content that assumes
 * a valid application object.
 *
 * The component fetches and displays:
 * - General application information (name, type, location, provisioning state)
 * - Environment and compute configuration (environment reference, compute kind, namespace)
 * - Associated resources in a table format with links to individual resource details
 * - System metadata (creation and modification timestamps and actors)
 *
 * @param props - Component properties
 * @param props.application - The UCP application object containing all application details
 * @param props.environmentName - The name of the environment this application belongs to
 *
 * @returns A React component rendering the complete application detail view
 *
 * @example
 * ```tsx
 * <ApplicationContent
 *   application={ucpApplicationData}
 *   environmentName="production"
 * />
 * ```
 */
function ApplicationContent({
  application,
  environmentName,
}: Readonly<{
  application: UCPApplication;
  environmentName: string;
}>) {
  const { t } = useTranslation();
  // Fetch resources for this application
  const [resources, resourcesError, resourcesLoading] = useApplicationResources(application.id);

  return (
    <SectionBox>
      {/* Header with Back Button */}
      <Button
        onClick={() => window.history.back()}
        startIcon={<Icon icon="mdi:arrow-left" />}
        sx={{ mb: 2 }}
      >
        {t('Back')}
      </Button>
      <SectionBox sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          {application.name}
        </Typography>
        <Typography variant="body2" color="textSecondary">
          {application.id}
        </Typography>
      </SectionBox>

      {/* Content */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <SectionBox title={t('General Information')}>
            <Box display="flex" flexDirection="column" gap={2}>
              <Box>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Name')}
                </Typography>
                <Typography variant="body1">{application.name}</Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Type')}
                </Typography>
                <Typography variant="body1">{application.type}</Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Location')}
                </Typography>
                <Typography variant="body1">{application.location}</Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Provisioning State')}
                </Typography>
                <Chip
                  label={translateRadiusStatus(application.properties.provisioningState, t)}
                  color={
                    application.properties.provisioningState === 'Succeeded' ? 'success' : 'default'
                  }
                  size="small"
                />
              </Box>
            </Box>
          </SectionBox>
        </Grid>

        <Grid item xs={12} md={6}>
          <SectionBox title={t('Environment & Compute')}>
            <Box display="flex" flexDirection="column" gap={2}>
              <Box>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Environment')}
                </Typography>
                {environmentName === 'N/A' ? (
                  <Typography variant="body1">{t('N/A')}</Typography>
                ) : (
                  <Link
                    routeName="environment-detail"
                    params={{
                      environmentId: encodeURIComponent(application.properties.environment ?? ''),
                    }}
                  >
                    {environmentName}
                  </Link>
                )}
              </Box>
              {application.properties.status?.compute?.kind && (
                <Box>
                  <Typography variant="subtitle2" color="textSecondary">
                    {t('Compute Kind')}
                  </Typography>
                  <Typography variant="body1">
                    {application.properties.status.compute.kind}
                  </Typography>
                </Box>
              )}
              {application.properties.status?.compute?.namespace && (
                <Box>
                  <Typography variant="subtitle2" color="textSecondary">
                    {t('Namespace')}
                  </Typography>
                  <Typography variant="body1">
                    {application.properties.status.compute.namespace}
                  </Typography>
                </Box>
              )}
            </Box>
          </SectionBox>
        </Grid>
      </Grid>

      <SectionBox title={t('Resources ({{count}})', { count: resources?.length || 0 })}>
        {resourcesLoading && (
          <Box display="flex" justifyContent="center" p={2}>
            <CircularProgress size={24} />
          </Box>
        )}
        {resourcesError && (
          <Typography color="error">
            {t('Error loading resources: {{message}}', { message: resourcesError.message })}
          </Typography>
        )}
        {!resourcesLoading && !resourcesError && resources && resources.length > 0 ? (
          <Table
            data={resources}
            columns={[
              {
                header: t('Name'),
                accessorKey: 'name',
                gridTemplate: 'auto',
                Cell: ({ row }: { row: { original: UCPResource } }) => (
                  <Link
                    routeName="resource-detail"
                    params={{ resourceId: encodeURIComponent(row.original.id) }}
                  >
                    {row.original.name}
                  </Link>
                ),
              },
              {
                header: t('Type'),
                accessorKey: 'type',
                Cell: ({ row }: ApplicationResourceCellProps) => {
                  const resourceType = row.original.type.split('/').pop() || row.original.type;
                  return <Chip label={resourceType} size="small" />;
                },
              },
              {
                header: t('Namespace'),
                accessorKey: 'namespace',
                Cell: ({ row }: ApplicationResourceCellProps) =>
                  row.original.properties.status?.compute?.namespace || t('N/A'),
              },
              {
                header: t('Provisioning State'),
                accessorKey: 'provisioningState',
                Cell: ({ row }: ApplicationResourceCellProps) => (
                  <Chip
                    label={translateRadiusStatus(row.original.properties.provisioningState, t)}
                    color={
                      row.original.properties.provisioningState === 'Succeeded'
                        ? 'success'
                        : 'default'
                    }
                    size="small"
                  />
                ),
              },
            ]}
          />
        ) : (
          !resourcesLoading &&
          !resourcesError && (
            <Typography color="textSecondary">
              {t('No resources found for this application')}
            </Typography>
          )
        )}
      </SectionBox>

      {application.systemData && (
        <SectionBox title={t('System Information')}>
          <Grid container spacing={2}>
            {application.systemData.createdAt && (
              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Created At')}
                </Typography>
                <Typography variant="body2">
                  {new Date(application.systemData.createdAt).toLocaleString()}
                </Typography>
              </Grid>
            )}
            {application.systemData.createdBy && (
              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Created By')}
                </Typography>
                <Typography variant="body2">{application.systemData.createdBy}</Typography>
              </Grid>
            )}
            {application.systemData.lastModifiedAt && (
              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Last Modified')}
                </Typography>
                <Typography variant="body2">
                  {new Date(application.systemData.lastModifiedAt).toLocaleString()}
                </Typography>
              </Grid>
            )}
            {application.systemData.lastModifiedBy && (
              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle2" color="textSecondary">
                  {t('Last Modified By')}
                </Typography>
                <Typography variant="body2">{application.systemData.lastModifiedBy}</Typography>
              </Grid>
            )}
          </Grid>
        </SectionBox>
      )}
    </SectionBox>
  );
}
