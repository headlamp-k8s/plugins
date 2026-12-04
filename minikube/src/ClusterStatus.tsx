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
import { Box, IconButton, Tooltip, Typography, useTheme } from '@mui/material';
import React from 'react';
import CommandCluster from './CommandCluster/CommandCluster';

interface ClusterStatusProps {
  cluster: {
    name: string;
  };
  error?: {
    status?: number;
  } | null;
}

export default function ClusterStatus({ cluster, error }: ClusterStatusProps) {
  const theme = useTheme() as any;
  const stateUnknown = error === undefined;
  const hasReachError = error && error.status !== 401 && error.status !== 403;
  const [openConfirmDialog, setOpenConfirmDialog] = React.useState<string | null>(null);

  return (
    <>
      <CommandCluster
        initialClusterName={cluster.name}
        open={openConfirmDialog === 'stopMinikube'}
        handleClose={cancel => {
          setOpenConfirmDialog('');
          if (cancel) {
            return;
          }
          // reload the browser to refresh the cluster list
          window.location.reload();
        }}
        onCommandDispatched={() => {
          setOpenConfirmDialog('');
        }}
        command={'stop'}
      />
      <CommandCluster
        initialClusterName={cluster.name}
        open={openConfirmDialog === 'startMinikube'}
        handleClose={cancel => {
          setOpenConfirmDialog('');
          if (cancel) {
            return;
          }
          // reload the browser to refresh the cluster list
          window.location.reload();
        }}
        onCommandDispatched={() => {
          setOpenConfirmDialog('');
        }}
        command={'start'}
      />
      <Box width="fit-content">
        <Box display="flex" alignItems="center" justifyContent="center">
          {hasReachError || stateUnknown ? (
            <Tooltip title="Start" placement="top" arrow>
              <IconButton
                aria-label="start"
                onClick={() => {
                  setOpenConfirmDialog('startMinikube');
                }}
                size="small"
                sx={{
                  p: 0,
                  minWidth: 16,
                  width: 16,
                  height: 16,
                  minHeight: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* <Icon icon="mdi:play" width={16} height={16} color={theme.palette.home.status.error} /> */}
                <Icon icon="mdi:play" width={16} height={16} color={theme.palette.common.primary} />
              </IconButton>
            </Tooltip>
          ) : (
            <Tooltip title="Stop" placement="top" arrow>
              <IconButton
                aria-label="stop"
                onClick={() => {
                  setOpenConfirmDialog('stopMinikube');
                }}
                size="small"
                sx={{
                  p: 0,
                  minWidth: 16,
                  width: 16,
                  height: 16,
                  minHeight: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* <Icon icon="mdi:stop" width={16} height={16} color={theme.palette.home.status.success} /> */}
                <Icon icon="mdi:stop" width={16} height={16} color={theme.palette.common.primary} />
              </IconButton>
            </Tooltip>
          )}
          <Typography
            variant="body2"
            style={{
              marginLeft: theme.spacing(1),
              color:
                hasReachError || stateUnknown
                  ? theme.palette.home.status.error
                  : theme.palette.home.status.success,
            }}
          >
            {hasReachError || stateUnknown ? 'Inactive' : 'Active'}
            {/* {JSON.stringify({hasReachError, stateUnknown})} */}
          </Typography>
        </Box>
      </Box>
    </>
  );
}
