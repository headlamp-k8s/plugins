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

import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Alert, Box, Button, CircularProgress, Link, Typography } from '@mui/material';
import { useState } from 'react';
import {
  apiProxyClient,
  fetchVeleroLogs,
  LogDownloadError,
  VeleroLogKind,
  veleroLogsCommand,
} from '../../utils/downloadRequest';

type LogsState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'loaded'; text: string }
  | { kind: 'error'; message: string; downloadURL?: string };

export function VeleroLogsSection(props: {
  kind: VeleroLogKind;
  name: string;
  namespace: string;
  cluster?: string;
}) {
  const { kind, name, namespace, cluster } = props;
  const [state, setState] = useState<LogsState>({ kind: 'idle' });
  const command = veleroLogsCommand(kind, name, namespace);

  async function load() {
    setState({ kind: 'loading' });
    try {
      const text = await fetchVeleroLogs(apiProxyClient(cluster), { kind, name, namespace });
      setState({ kind: 'loaded', text });
    } catch (err) {
      setState({
        kind: 'error',
        message: (err as Error).message,
        downloadURL: err instanceof LogDownloadError ? err.downloadURL : undefined,
      });
    }
  }

  return (
    <SectionBox title="Logs">
      {/* Loading creates a DownloadRequest, so only do it when asked. */}
      <Box display="flex" alignItems="center" gap={2} mb={2}>
        <Button variant="contained" onClick={load} disabled={state.kind === 'loading'}>
          {state.kind === 'loaded' ? 'Reload logs' : 'Load logs'}
        </Button>
        {state.kind === 'loading' && <CircularProgress size={20} />}
      </Box>

      {state.kind === 'error' && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <Typography variant="body2">{state.message}</Typography>
          {state.downloadURL && (
            <Typography variant="body2" mt={1}>
              The object storage URL may not be reachable from the browser.{' '}
              <Link href={state.downloadURL} target="_blank" rel="noopener noreferrer">
                Open the log file directly
              </Link>{' '}
              (link expires in about 10 minutes).
            </Typography>
          )}
          <Typography variant="body2" mt={1}>
            Or run: <code>{command}</code>
          </Typography>
        </Alert>
      )}

      {state.kind === 'loaded' && (
        <Box
          component="pre"
          sx={{
            m: 0,
            p: 2,
            maxHeight: 500,
            overflow: 'auto',
            fontSize: '0.8rem',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
            bgcolor: 'action.hover',
            borderRadius: 1,
          }}
        >
          {state.text || 'The log file is empty.'}
        </Box>
      )}
    </SectionBox>
  );
}
