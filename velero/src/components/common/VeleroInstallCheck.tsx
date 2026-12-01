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

import { Box, CircularProgress, Grid, Link as MuiLink, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useVeleroInstalled } from '../../hooks/useVeleroInstalled';

const LEARN_MORE_URL = 'https://github.com/kubernetes-sigs/headlamp/issues/5198';

function NotInstalledBanner({ isLoading }: { isLoading: boolean }) {
  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" p={2} minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box display="flex" justifyContent="center" alignItems="center" p={2} minHeight="200px">
      <Grid container spacing={2} direction="column" justifyContent="center" alignItems="center">
        <Grid item>
          <Typography variant="h5">Velero was not detected on this cluster</Typography>
        </Grid>
        <Grid item>
          <Typography>
            Install Velero to view schedules, backups, and restores here.{' '}
            <MuiLink href={LEARN_MORE_URL} target="_blank" rel="noopener noreferrer">
              Learn more
            </MuiLink>
          </Typography>
        </Grid>
      </Grid>
    </Box>
  );
}

function DiscoveryErrorBanner({ error }: { error: Error }) {
  return (
    <Box display="flex" justifyContent="center" alignItems="center" p={2} minHeight="200px">
      <Grid container spacing={2} direction="column" justifyContent="center" alignItems="center">
        <Grid item>
          <Typography variant="h5">Unable to check for Velero</Typography>
        </Grid>
        <Grid item>
          <Typography>
            The Velero API probe failed ({error.message}). This is not the same as Velero being
            missing — check cluster access, RBAC, or network connectivity and try again.
          </Typography>
        </Grid>
      </Grid>
    </Box>
  );
}

/** Gates Phase 2 pages until the Velero API group is available. */
export function VeleroInstallCheck({
  children,
  fallback,
  cluster,
}: {
  children: ReactNode;
  fallback?: ReactNode;
  /** Cluster to probe. Defaults to the cluster selected in the URL. */
  cluster?: string;
}) {
  const { installed, loading, error } = useVeleroInstalled(cluster);

  if (error) {
    return <DiscoveryErrorBanner error={error} />;
  }

  if (installed !== true) {
    return <>{fallback ?? <NotInstalledBanner isLoading={loading} />}</>;
  }

  return <>{children}</>;
}
