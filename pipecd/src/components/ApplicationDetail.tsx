/*
 * Copyright 2025 The Kubernetes Authors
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
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  Link,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import React, { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { getApplication, isConfigured, listDeployments, loadConfig } from '../api/pipecd';
import type { Application, Deployment, SyncStatus } from '../types/pipecd';
import type { AlertSeverity } from '../utils/alert';
import { alertTextSx } from '../utils/alert';
import { duration, formatTimestamp, relativeTime } from '../utils/time';
import { REQUEST_TIMEOUT_MS, withTimeout } from '../utils/timeout';
import { triggeredBy } from '../utils/trigger';
import { consoleURL, pluginURL } from '../utils/url';
import { lastSyncedAt } from './ApplicationList';
import { DeploymentStatusLabel } from './DeploymentStatusLabel';
import { KindBadge } from './KindBadge';
import { NotConfigured } from './NotConfigured';
import { SyncButton } from './SyncButton';
import { SyncStatusLabel } from './SyncStatusLabel';

const DEPLOYMENT_PAGE_SIZE = 20;

const SYNC_SEVERITY: Record<SyncStatus, AlertSeverity> = {
  UNKNOWN: 'info',
  SYNCED: 'success',
  DEPLOYING: 'info',
  OUT_OF_SYNC: 'error',
  INVALID_CONFIG: 'warning',
};

function DetailRow({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return (
    <TableRow>
      <TableCell sx={{ fontWeight: 600, width: 180, verticalAlign: 'top', border: 0 }}>
        {label}
      </TableCell>
      <TableCell sx={{ border: 0 }}>{children}</TableCell>
    </TableRow>
  );
}

export function ApplicationDetail(): JSX.Element {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const config = loadConfig();

  const [app, setApp] = useState<Application | null>(null);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deploymentsLoading, setDeploymentsLoading] = useState(true);
  const [deploymentsError, setDeploymentsError] = useState<string | null>(null);
  const [deploymentsCursor, setDeploymentsCursor] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  // Set only by a reload after a sync or Refresh, never by a new id or new settings.
  const backgroundReload = useRef(false);
  const loadMoreController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isConfigured(config) || !id) {
      setLoading(false);
      return;
    }

    loadMoreController.current?.abort();
    loadMoreController.current = null;
    setLoadingMore(false);

    const controller = new AbortController();
    let cancelled = false;
    // A reload after a sync or Refresh stays in the background, so it does not
    // unmount the Sync button and lose its result message.
    const background = backgroundReload.current;
    backgroundReload.current = false;
    setLoading(!background);
    setRefreshing(background);
    setError(null);
    setRefreshError(null);
    if (!background) {
      // Drop the previous application, so a failed fetch for a new id or new
      // settings cannot show it, or its Sync button, again.
      setApp(null);
      setDeployments([]);
      setDeploymentsCursor('');
      setDeploymentsLoading(true);
      setDeploymentsError(null);
    }

    const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));
    const timedOut = t('The request timed out.');

    // Loaded separately, so a failed history still leaves the application usable.
    const appRequest = withTimeout(getApplication(config, id), REQUEST_TIMEOUT_MS, timedOut)
      .then(application => {
        if (!cancelled) setApp(application);
      })
      .catch(err => {
        if (cancelled) return;
        // A failed refresh keeps the page that is already on screen.
        if (background) {
          setRefreshError(messageOf(err));
          return;
        }
        setError(messageOf(err));
        // Without the application there is no page to show the history on.
        controller.abort();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const deploymentsRequest = withTimeout(
      listDeployments(config, {
        applicationId: id,
        pageSize: DEPLOYMENT_PAGE_SIZE,
        signal: controller.signal,
      }),
      REQUEST_TIMEOUT_MS,
      timedOut
    )
      .then(response => {
        if (cancelled) return;
        setDeployments(response.deployments ?? []);
        setDeploymentsCursor(response.cursor ?? '');
        setDeploymentsError(null);
      })
      .catch(err => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return;
        // On a refresh, any history already on screen stays below this error.
        setDeploymentsError(messageOf(err));
      })
      .finally(() => {
        if (!cancelled) setDeploymentsLoading(false);
      });

    void Promise.allSettled([appRequest, deploymentsRequest]).then(() => {
      if (!cancelled) setRefreshing(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
      loadMoreController.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, config.baseURL, config.apiKey, reloadToken]);

  const handleLoadMore = async (): Promise<void> => {
    if (!isConfigured(config) || !id || !deploymentsCursor || loadingMore || refreshing) return;

    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;

    setLoadingMore(true);
    setDeploymentsError(null);

    try {
      const response = await withTimeout(
        listDeployments(config, {
          applicationId: id,
          pageSize: DEPLOYMENT_PAGE_SIZE,
          cursor: deploymentsCursor,
          signal: controller.signal,
        }),
        REQUEST_TIMEOUT_MS,
        t('The request timed out.')
      );
      if (controller.signal.aborted) return;

      const next = response.deployments ?? [];
      setDeployments(prev => {
        const seen = new Set(prev.map(d => d.id));
        return [...prev, ...next.filter(d => !seen.has(d.id))];
      });
      setDeploymentsCursor(
        response.cursor && response.cursor !== deploymentsCursor ? response.cursor : ''
      );
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return;
      setDeploymentsError(err instanceof Error ? err.message : String(err));
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  };

  if (!isConfigured(config)) {
    return <NotConfigured />;
  }

  return (
    <Box sx={{ p: 3 }}>
      <Link component={RouterLink} to={pluginURL('/pipecd/applications')} variant="body2">
        ← {t('Back to applications')}
      </Link>

      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          <strong>{t('Failed to load application')}</strong>
          <br />
          {error}
        </Alert>
      )}

      {loading && (
        <Box sx={{ mt: 2 }}>
          <Skeleton variant="text" width={280} height={40} />
          <Skeleton variant="rectangular" height={180} sx={{ mt: 2 }} />
        </Box>
      )}

      {!loading && !error && !app && (
        <Typography color="text.secondary" sx={{ mt: 4 }}>
          {t('Application not found.')}
        </Typography>
      )}

      {!loading && app && (
        <>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            gap={2}
            sx={{ mt: 2, mb: 2 }}
          >
            {/* minWidth: 0 lets the title ellipsize instead of pushing the
                badges and actions out of place on a long name. */}
            <Stack direction="row" alignItems="center" gap={1.5} sx={{ minWidth: 0, flexGrow: 1 }}>
              <Tooltip title={app.name} arrow>
                <Typography variant="h5" fontWeight={700} noWrap sx={{ minWidth: 0 }}>
                  {app.name}
                </Typography>
              </Tooltip>
              <Stack direction="row" alignItems="center" gap={1.5} sx={{ flexShrink: 0 }}>
                <SyncStatusLabel status={app.syncState?.status} />
                <KindBadge kind={app.kind} />
              </Stack>
            </Stack>

            <Stack direction="row" alignItems="center" gap={1} sx={{ flexShrink: 0 }}>
              <Button
                size="small"
                variant="outlined"
                disabled={refreshing}
                onClick={() => {
                  backgroundReload.current = true;
                  setReloadToken(token => token + 1);
                }}
                startIcon={
                  refreshing ? <CircularProgress size={14} /> : <Icon icon="mdi:refresh" />
                }
                sx={{ whiteSpace: 'nowrap' }}
              >
                {t('Refresh')}
              </Button>

              <SyncButton
                config={config}
                applicationId={app.id}
                applicationName={app.name}
                disabled={app.disabled}
                onSynced={() => {
                  backgroundReload.current = true;
                  setReloadToken(token => token + 1);
                }}
              />

              <Button
                size="small"
                variant="outlined"
                href={consoleURL(config.baseURL, `/applications/${app.id}`, app.projectId)}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ whiteSpace: 'nowrap' }}
              >
                {t('Open in PipeCD')}
              </Button>
            </Stack>
          </Stack>

          {refreshError && (
            <Alert severity="warning" sx={[{ mb: 2 }, alertTextSx('warning')]}>
              {t('Could not refresh the application: {{error}}', { error: refreshError })}
            </Alert>
          )}

          {app.syncState?.shortReason && (
            <Alert
              severity={SYNC_SEVERITY[app.syncState.status ?? 'UNKNOWN'] ?? 'info'}
              sx={[
                { mb: 2 },
                alertTextSx(SYNC_SEVERITY[app.syncState.status ?? 'UNKNOWN'] ?? 'info'),
              ]}
            >
              {app.syncState.shortReason}
            </Alert>
          )}

          <Paper variant="outlined" sx={{ mb: 3 }}>
            <Table size="small" aria-label="application-details">
              <TableBody>
                {app.description && (
                  <DetailRow label={t('Description')}>{app.description}</DetailRow>
                )}
                <DetailRow label={t('Repository')}>
                  <Typography variant="body2" fontFamily="monospace">
                    {app.gitPath?.repo?.id ?? '—'}
                  </Typography>
                </DetailRow>
                <DetailRow label={t('Path')}>
                  <Typography variant="body2" fontFamily="monospace">
                    {app.gitPath?.path || '—'}
                  </Typography>
                </DetailRow>
                <DetailRow label={t('Piped')}>
                  <Typography variant="body2" fontFamily="monospace">
                    {app.pipedId}
                  </Typography>
                </DetailRow>
                <DetailRow label={t('Platform provider')}>{app.cloudProvider || '—'}</DetailRow>
                {app.labels && Object.keys(app.labels).length > 0 && (
                  <DetailRow label={t('Labels')}>
                    <Typography variant="body2" fontFamily="monospace">
                      {Object.entries(app.labels)
                        .map(([key, value]) => `${key}: ${value}`)
                        .join(', ')}
                    </Typography>
                  </DetailRow>
                )}
                <DetailRow label={t('Last Synced')}>{formatTimestamp(lastSyncedAt(app))}</DetailRow>
              </TableBody>
            </Table>
          </Paper>

          <Typography variant="h6" fontWeight={700} gutterBottom>
            {t('Deployments')}
          </Typography>
          <Divider sx={{ mb: 2 }} />

          {deploymentsError && (
            <Alert severity="error" sx={[{ mb: 2 }, alertTextSx('error')]}>
              {t('Failed to load deployments: {{error}}', { error: deploymentsError })}
            </Alert>
          )}

          {deploymentsLoading ? (
            <Typography color="text.secondary">{t('Loading deployments…')}</Typography>
          ) : deployments.length === 0 ? (
            // After an error the history is unknown, not empty.
            !deploymentsError && (
              <Typography color="text.secondary">
                {t('No deployments yet for this application.')}
              </Typography>
            )
          ) : (
            <Table aria-label="deployment-history" size="small">
              <TableHead>
                <TableRow sx={{ '& .MuiTableCell-root': { fontWeight: 700 } }}>
                  <TableCell>{t('Summary')}</TableCell>
                  <TableCell>{t('Status')}</TableCell>
                  <TableCell>{t('Triggered by')}</TableCell>
                  <TableCell>{t('Started')}</TableCell>
                  <TableCell>{t('Duration')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {deployments.map(deployment => (
                  <TableRow key={deployment.id} hover>
                    <TableCell>
                      <Link
                        component={RouterLink}
                        to={pluginURL(`/pipecd/deployments/${deployment.id}`)}
                        variant="body2"
                        underline="hover"
                        sx={{ display: 'block', maxWidth: 620 }}
                      >
                        {deployment.summary || deployment.id}
                      </Link>
                      {deployment.trigger?.commit?.hash && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          fontFamily="monospace"
                          display="block"
                          sx={{ mt: 0.25 }}
                        >
                          {deployment.trigger.commit.hash.slice(0, 8)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <DeploymentStatusLabel status={deployment.status} />
                    </TableCell>
                    <TableCell>
                      <Tooltip title={triggeredBy(deployment.trigger, t).detail ?? ''} arrow>
                        <Typography variant="body2">
                          {triggeredBy(deployment.trigger, t).label}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Tooltip title={formatTimestamp(deployment.createdAt)} arrow>
                        <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                          {relativeTime(deployment.createdAt, t)}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                        {duration(deployment.createdAt, deployment.completedAt)}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {deploymentsCursor && (
            <Box sx={{ mt: 2, display: 'flex', justifyContent: 'center' }}>
              <Button
                size="small"
                variant="outlined"
                disabled={loadingMore || refreshing}
                onClick={() => void handleLoadMore()}
                startIcon={loadingMore ? <CircularProgress size={14} /> : undefined}
              >
                {loadingMore ? t('Loading…') : t('Load more')}
              </Button>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
