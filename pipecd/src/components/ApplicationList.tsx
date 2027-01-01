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
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  Link,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { isConfigured, loadConfig, PipeCDApiError } from '../api/pipecd';
import type { Application, ApplicationKind, SyncStatus } from '../types/pipecd';
import { listAllApplications } from '../utils/applications';
import { formatTimestamp, relativeTime } from '../utils/time';
import { consoleURL, pluginURL } from '../utils/url';
import { KindBadge, useKindLabels } from './KindBadge';
import { NotConfigured } from './NotConfigured';
import { SyncStatusLabel, useSyncStatusLabels } from './SyncStatusLabel';

const MAX_DESCRIPTION_LENGTH = 90;

/**
 * When the last successful deployment ran.
 *
 * Not syncState.timestamp: that is when the status was last reported, and
 * drift detection sets it even for OUT_OF_SYNC. PipeCD often omits completedAt
 * on the deployment reference, so startedAt is the fallback.
 */
export function lastSyncedAt(app: Application): number | undefined {
  return (
    app.mostRecentSuccessfulDeployment?.completedAt || app.mostRecentSuccessfulDeployment?.startedAt
  );
}

function summarizeDescription(description: string): string {
  const plain = description
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // markdown links -> link text only
    .replace(/\\\s*\n/g, ' ') // markdown backslash line-continuations
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > MAX_DESCRIPTION_LENGTH
    ? `${plain.slice(0, MAX_DESCRIPTION_LENGTH)}…`
    : plain;
}

function LoadingSkeleton(): JSX.Element {
  const { t } = useTranslation();
  return (
    <Table aria-label="loading-skeleton">
      <TableHead>
        <TableRow>
          {[t('Name'), t('Kind'), t('Sync Status'), t('Last Deployed'), t('Git Path')].map(h => (
            <TableCell key={h}>
              <strong>{h}</strong>
            </TableCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {Array.from({ length: 5 }).map((_, i) => (
          <TableRow key={i}>
            {Array.from({ length: 5 }).map((__, j) => (
              <TableCell key={j}>
                <Skeleton variant="text" width={j === 0 ? 160 : 100} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const ALL_KINDS: ApplicationKind[] = [
  'KUBERNETES',
  'TERRAFORM',
  'CLOUD_RUN',
  'LAMBDA',
  'ECS',
  'UNKNOWN',
];

const ALL_SYNC_STATUSES: SyncStatus[] = [
  'SYNCED',
  'DEPLOYING',
  'OUT_OF_SYNC',
  'INVALID_CONFIG',
  'UNKNOWN',
];

export function ApplicationList(): JSX.Element {
  const { t } = useTranslation();
  const kindLabels = useKindLabels();
  const syncStatusLabels = useSyncStatusLabels();
  const config = loadConfig();

  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<Date | null>(null);

  const [kindFilter, setKindFilter] = useState<ApplicationKind | 'ALL'>('ALL');
  const [syncFilter, setSyncFilter] = useState<SyncStatus | 'ALL'>('ALL');
  const [showDisabled, setShowDisabled] = useState(false);
  const [search, setSearch] = useState('');

  const inFlight = useRef<AbortController | null>(null);

  const fetchApps = useCallback(
    async (signal?: AbortSignal) => {
      if (!isConfigured(config)) return;
      setLoading(true);
      setError(null);
      try {
        // PipeCD returns a page at a time. Without following the cursor only
        // the newest page is listed, and search and filtering only see that.
        const collected = await listAllApplications(config, {
          disabled: showDisabled,
          signal,
          timedOut: t('The request timed out.'),
          tooManyPages: t('The server sent too many pages of applications.'),
        });
        if (signal?.aborted) return;
        setApps(collected);
        setLastFetched(new Date());
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (err instanceof PipeCDApiError) {
          setError(
            t('API error {{status}}: {{message}}', { status: err.status, message: err.message })
          );
        } else {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        // A superseded request must not clear the loading state of the one that
        // replaced it.
        if (!signal?.aborted) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.baseURL, config.apiKey, showDisabled]
  );

  /** Starts a fetch, cancelling whatever was already running. */
  const refetch = useCallback(() => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    void fetchApps(controller.signal);
    return controller;
  }, [fetchApps]);

  useEffect(() => {
    if (!isConfigured(config)) {
      setLoading(false);
      return;
    }
    refetch();
    // Refresh replaces the controller, so abort whichever request is current.
    return () => inFlight.current?.abort();
  }, [refetch, config.baseURL, config.apiKey]);

  if (!isConfigured(config)) {
    return <NotConfigured />;
  }

  // Filter by platform here, not on the server. The server matches the
  // deprecated Application.kind, which a plugin-arch piped leaves at zero
  // (Kubernetes), so its Terraform, Lambda, Cloud Run and ECS apps would never
  // match. app.kind is already resolved from the deploy targets.
  const filtered = apps.filter(app => {
    if (kindFilter !== 'ALL' && app.kind !== kindFilter) return false;
    const appSyncStatus = app.syncState?.status ?? 'UNKNOWN';
    if (syncFilter !== 'ALL' && appSyncStatus !== syncFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      app.name.toLowerCase().includes(q) ||
      app.gitPath?.repo?.id?.toLowerCase().includes(q) ||
      app.gitPath?.path?.toLowerCase().includes(q)
    );
  });

  return (
    <Box sx={{ p: 3 }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        mb={2}
        flexWrap="wrap"
        gap={1}
      >
        <Box>
          <Typography variant="h5" fontWeight={700}>
            {t('PipeCD Applications')}
          </Typography>
          {lastFetched && (
            <Typography variant="caption" color="text.secondary">
              {t('Last updated: {{time}}', { time: lastFetched.toLocaleTimeString() })}
            </Typography>
          )}
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <FormControl size="small" variant="outlined" sx={{ minWidth: 140 }}>
            <InputLabel id="kind-filter-label">{t('Platform')}</InputLabel>
            <Select
              labelId="kind-filter-label"
              id="kind-filter"
              value={kindFilter}
              label={t('Platform')}
              onChange={e => setKindFilter(e.target.value as ApplicationKind | 'ALL')}
            >
              <MenuItem value="ALL">{t('All')}</MenuItem>
              {ALL_KINDS.map(k => (
                <MenuItem key={k} value={k}>
                  {kindLabels[k]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" variant="outlined" sx={{ minWidth: 150 }}>
            <InputLabel id="sync-status-filter-label">{t('Sync Status')}</InputLabel>
            <Select
              labelId="sync-status-filter-label"
              id="sync-status-filter"
              value={syncFilter}
              label={t('Sync Status')}
              onChange={e => setSyncFilter(e.target.value as SyncStatus | 'ALL')}
            >
              <MenuItem value="ALL">{t('All')}</MenuItem>
              {ALL_SYNC_STATUSES.map(s => (
                <MenuItem key={s} value={s}>
                  {syncStatusLabels[s]}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            id="app-search"
            size="small"
            variant="outlined"
            label={t('Search applications')}
            placeholder={t('Name or repository')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            sx={{ minWidth: 240 }}
          />

          <FormControlLabel
            control={
              <Switch
                id="show-disabled-toggle"
                size="small"
                checked={showDisabled}
                onChange={e => setShowDisabled(e.target.checked)}
              />
            }
            label={t('Show disabled')}
            sx={{ whiteSpace: 'nowrap', ml: 0 }}
          />

          <Tooltip title={t('Refresh')}>
            <span>
              <Button
                variant="outlined"
                size="small"
                onClick={() => refetch()}
                disabled={loading}
                startIcon={loading ? <CircularProgress size={14} /> : undefined}
                // Match the 40px height of the small outlined inputs beside it.
                sx={{ height: 40, whiteSpace: 'nowrap' }}
              >
                {t('Refresh')}
              </Button>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      <Divider sx={{ mb: 2 }} />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          <strong>{t('Failed to load applications')}</strong>
          <br />
          {error}
        </Alert>
      )}

      {loading && <LoadingSkeleton />}

      {!loading && !error && lastFetched !== null && filtered.length === 0 && (
        <Box textAlign="center" py={8}>
          <Typography color="text.secondary" mb={1}>
            {apps.length === 0
              ? showDisabled
                ? t('No disabled PipeCD applications found.')
                : t('No PipeCD applications found.')
              : t('No applications match the current filter.')}
          </Typography>
          {apps.length === 0 && !showDisabled && (
            <Typography variant="caption" color="text.secondary">
              {t('Make sure your PipeCD project has at least one application registered.')}
            </Typography>
          )}
        </Box>
      )}

      {!loading && filtered.length > 0 && (
        <Table aria-label="pipecd-applications-table" sx={{ '& .MuiTableCell-root': { py: 1.2 } }}>
          <TableHead>
            <TableRow sx={{ '& .MuiTableCell-root': { fontWeight: 700 } }}>
              <TableCell>{t('Name')}</TableCell>
              <TableCell>{t('Platform')}</TableCell>
              <TableCell>{t('Sync Status')}</TableCell>
              <TableCell>{t('Last Synced')}</TableCell>
              <TableCell>{t('Repository')}</TableCell>
              <TableCell></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map(app => (
              <TableRow key={app.id} hover sx={{ '&:last-child td': { border: 0 } }}>
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Link
                      component={RouterLink}
                      to={pluginURL(`/pipecd/applications/${app.id}`)}
                      variant="body2"
                      fontWeight={600}
                    >
                      {app.name}
                    </Link>
                    {app.disabled && <Chip label={t('Disabled')} size="small" variant="outlined" />}
                  </Stack>
                  {app.description && (
                    <Tooltip title={app.description.replace(/\\\s*\n/g, ' ')} arrow>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        noWrap
                        display="block"
                        maxWidth={360}
                      >
                        {summarizeDescription(app.description)}
                      </Typography>
                    </Tooltip>
                  )}
                </TableCell>

                <TableCell>
                  <KindBadge kind={app.kind} />
                </TableCell>

                <TableCell>
                  <Tooltip title={app.syncState?.shortReason ?? ''} arrow>
                    <span>
                      <SyncStatusLabel status={app.syncState?.status} />
                    </span>
                  </Tooltip>
                </TableCell>

                <TableCell>
                  <Tooltip title={formatTimestamp(lastSyncedAt(app))} arrow>
                    <Typography variant="body2">{relativeTime(lastSyncedAt(app), t)}</Typography>
                  </Tooltip>
                  {app.mostRecentSuccessfulDeployment?.summary && (
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {app.mostRecentSuccessfulDeployment.summary.slice(0, 60)}
                      {app.mostRecentSuccessfulDeployment.summary.length > 60 ? '…' : ''}
                    </Typography>
                  )}
                </TableCell>

                <TableCell>
                  <Typography variant="body2" fontFamily="monospace" fontSize="0.78rem">
                    {app.gitPath?.repo?.id ?? '—'}
                  </Typography>
                  {app.gitPath?.path && (
                    <Typography variant="caption" color="text.secondary" fontFamily="monospace">
                      {app.gitPath.path}
                    </Typography>
                  )}
                </TableCell>

                <TableCell align="right">
                  <Button
                    size="small"
                    variant="text"
                    href={consoleURL(config.baseURL, `/applications/${app.id}`, app.projectId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    {t('Open in PipeCD')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  );
}
