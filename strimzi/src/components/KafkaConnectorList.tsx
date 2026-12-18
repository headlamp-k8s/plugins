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

import React from 'react';
import {
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  ResourceListView,
  type ColumnType,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { KafkaConnector } from '../resources/kafkaConnector';
import type { KafkaConnectorInterface, KafkaConnectorState } from '../resources/kafkaConnector';
import { getErrorMessage } from '../utils/errors';
import { requestInCluster } from '../utils/requestInCluster';
import { useStrimziApiVersions } from '../hooks/useStrimziApiVersions';
import { StrimziNotInstalledMessage } from './StrimziNotInstalledMessage';
import { readyChipProps } from '../utils/readyChip';
import { Toast, ToastMessage } from './Toast';

const STATE_CHIP_COLORS: Record<KafkaConnectorState, 'success' | 'warning' | 'default'> = {
  running: 'success',
  paused: 'warning',
  stopped: 'default',
};

/**
 * List view for `KafkaConnector` resources.
 *
 * Shows the desired state from the spec (the user-controlled column) and
 * the runtime state from `status.connectorStatus.connector.state` (what
 * Kafka Connect is actually doing). Pause / Resume actions are
 * single-field PATCHes against `spec.state` so they remain safe even on
 * connectors authored as YAML elsewhere.
 */
export function KafkaConnectorList() {
  const theme = useTheme();
  const { ready, installed, kafka: kafkaVersion } = useStrimziApiVersions();

  if (ready && !installed) return <StrimziNotInstalledMessage />;

  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [pendingState, setPendingState] = React.useState<{
    connector: KafkaConnectorInterface;
    // Cluster the connector is in, so the change goes to that cluster.
    cluster?: string;
    targetState: KafkaConnectorState;
  } | null>(null);

  const patchState = async (
    connector: KafkaConnectorInterface,
    targetState: KafkaConnectorState,
    cluster?: string
  ) => {
    const path = `/apis/kafka.strimzi.io/${kafkaVersion}/namespaces/${connector.metadata.namespace}/kafkaconnectors/${connector.metadata.name}`;
    try {
      await requestInCluster(cluster, path, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/merge-patch+json' },
        body: JSON.stringify({ spec: { state: targetState } }),
      });
      setToast({
        message: `Connector "${connector.metadata.name}" set to ${targetState}`,
        type: 'success',
      });
    } catch (err: unknown) {
      setToast({
        message: getErrorMessage(err) || `Failed to set connector to ${targetState}`,
        type: 'error',
      });
    }
  };

  const confirmStateChange = async () => {
    if (!pendingState) return;
    const { connector, targetState, cluster } = pendingState;
    setPendingState(null);
    await patchState(connector, targetState, cluster);
  };

  const stateChip = (state: KafkaConnectorState) => (
    <Chip
      label={state}
      variant={theme.palette.mode === 'dark' ? 'outlined' : 'filled'}
      size="small"
      color={STATE_CHIP_COLORS[state]}
      sx={{ borderRadius: '4px', textTransform: 'capitalize' }}
    />
  );

  const columns: (ColumnType | ResourceTableColumn<KafkaConnector>)[] = [
    'name',
    'namespace',
    {
      id: 'cluster',
      label: 'Connect cluster',
      getValue: (item: KafkaConnector) => item.connectClusterName || '-',
    },
    {
      id: 'class',
      label: 'Class',
      getValue: (item: KafkaConnector) => item.connectorClass,
    },
    {
      id: 'tasks',
      label: 'Tasks max',
      getValue: (item: KafkaConnector) => item.tasksMax ?? '-',
    },
    {
      id: 'desired',
      label: 'Desired state',
      getValue: (item: KafkaConnector) => item.desiredState,
      render: (item: KafkaConnector) => stateChip(item.desiredState),
    },
    {
      id: 'runtime',
      label: 'Runtime state',
      getValue: (item: KafkaConnector) => item.runtimeState ?? '-',
    },
    {
      id: 'status',
      label: 'Status',
      getValue: (item: KafkaConnector) => String(item.readyStatus ?? 'Unknown'),
      render: (item: KafkaConnector) => {
        const { label, color } = readyChipProps(item.readyStatus);
        return (
          <Chip
            label={label}
            variant={theme.palette.mode === 'dark' ? 'outlined' : 'filled'}
            size="medium"
            color={color}
            sx={{ borderRadius: '4px' }}
          />
        );
      },
    },
    {
      id: 'actions',
      label: 'Actions',
      // The rendered button depends on the desired state, so the cell value has
      // to change with it for the table to pick the new state up.
      getValue: (item: KafkaConnector) => item.desiredState,
      render: (item: KafkaConnector) => {
        const desired = item.desiredState;
        if (desired === 'paused') {
          return (
            <Button
              size="small"
              variant="contained"
              color="primary"
              onClick={() =>
                setPendingState({
                  connector: item.jsonData,
                  cluster: item.cluster,
                  targetState: 'running',
                })
              }
            >
              Resume
            </Button>
          );
        }
        if (desired === 'running') {
          return (
            <Button
              size="small"
              variant="contained"
              color="warning"
              onClick={() =>
                setPendingState({
                  connector: item.jsonData,
                  cluster: item.cluster,
                  targetState: 'paused',
                })
              }
            >
              Pause
            </Button>
          );
        }
        return (
          <Button
            size="small"
            variant="contained"
            color="primary"
            onClick={() =>
              setPendingState({
                connector: item.jsonData,
                cluster: item.cluster,
                targetState: 'running',
              })
            }
          >
            Start
          </Button>
        );
      },
    },
    'age',
  ];

  return (
    <>
      <ResourceListView title="Kafka Connectors" resourceClass={KafkaConnector} columns={columns} />
      <Dialog
        open={pendingState !== null}
        onClose={() => setPendingState(null)}
        aria-labelledby="connector-state-dialog-title"
        aria-describedby="connector-state-dialog-description"
      >
        <DialogTitle id="connector-state-dialog-title">Change connector state</DialogTitle>
        <DialogContent>
          <DialogContentText id="connector-state-dialog-description">
            Set connector{' '}
            <strong>{pendingState?.connector.metadata.name}</strong> to{' '}
            <strong>{pendingState?.targetState}</strong>?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingState(null)}>Cancel</Button>
          <Button
            onClick={confirmStateChange}
            color={pendingState?.targetState === 'paused' ? 'warning' : 'primary'}
            variant="contained"
            autoFocus
          >
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
