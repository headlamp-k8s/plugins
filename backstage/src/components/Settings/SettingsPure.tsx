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

import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Alert, MenuItem, Select } from '@mui/material';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import InputLabel from '@mui/material/InputLabel';
import TextField from '@mui/material/TextField';
import React from 'react';

export interface SettingsData {
  [cluster: string]: { backstageUrl?: string };
}

export interface SettingsPureProps {
  data: SettingsData;
  clusters: Record<string, any>;
  selectedCluster: string;
  validUrl: boolean;
  hidden?: boolean;
  disabled?: boolean;
  onClusterChange: (cluster: string) => void;
  onUrlChange: (url: string) => void;
}

export const SettingsPure: React.FC<SettingsPureProps> = ({
  data,
  clusters,
  selectedCluster,
  validUrl,
  hidden = false,
  disabled = false,
  onClusterChange,
  onUrlChange,
}) => {
  const selectedClusterData = data?.[selectedCluster] || {};
  const backstageUrl = selectedClusterData?.backstageUrl || '';

  const settingsRows = [
    {
      name: 'Backstage URL',
      value: (
        <TextField
          helperText={!validUrl && backstageUrl ? 'Invalid URL' : 'Enter Backstage URL'}
          error={!validUrl && backstageUrl !== ''}
          disabled={disabled}
          value={backstageUrl}
          onChange={e => onUrlChange(e.target.value)}
        />
      ),
    },
  ];

  return (
    <SectionBox title="Settings">
      <Alert
        severity="info"
        sx={theme => ({
          mb: 2,
          color: theme.palette.text.primary,
          backgroundColor: theme.palette.background.paper,
        })}
      >
        The "View in Backstage" button is shown only on resources that have Backstage labels (e.g.
        "backstage.io/kubernetes-id").
      </Alert>
      <FormControl sx={{ minWidth: 120 }}>
        <InputLabel id="backstage-cluster-selector">Cluster</InputLabel>
        <Select
          labelId="backstage-cluster-selector"
          id="backstage-cluster-selector-select"
          value={selectedCluster}
          onChange={e => onClusterChange(e.target.value as string)}
          renderValue={value => value}
        >
          {Object.keys(clusters).map(clusterName => (
            <MenuItem key={clusterName} value={clusterName}>
              {data?.[clusterName]?.backstageUrl ? `✓ ${clusterName}` : clusterName}
            </MenuItem>
          ))}
        </Select>
        <FormHelperText>Clusters marked with "✓" have assigned Backstage URLs.</FormHelperText>
      </FormControl>
      {!hidden && <NameValueTable rows={settingsRows} />}
    </SectionBox>
  );
};
