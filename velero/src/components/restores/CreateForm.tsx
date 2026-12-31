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

import {
  Box,
  Button,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import FreeSoloMulti from '../common/FreeSoloMulti';
import { useFreeSoloMulti } from '../common/useFreeSoloMulti';
import {
  nextBackupSelection,
  type RestoreCreateFormProps,
  type RestoreCreateInput,
} from './createTypes';

/** Create Restore form — adapted from reasonerjt prototype. */
export default function RestoreCreateForm({
  backups,
  backupsLoaded,
  backupLookupFailed,
  namespaces,
  defaultBackupName = '',
  onSubmit,
  onCancel,
}: RestoreCreateFormProps) {
  const [name, setName] = useState('');
  const [backupName, setBackupName] = useState(defaultBackupName);
  const [allowInitialBackup, setAllowInitialBackup] = useState(defaultBackupName === '');
  const includedNamespaces = useFreeSoloMulti();
  const excludedNamespaces = useFreeSoloMulti();
  const [restorePVs, setRestorePVs] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const result = nextBackupSelection(backupName, backups, allowInitialBackup, backupsLoaded);
    if (backupName && !result.next) {
      setError('The selected backup is no longer available. Choose another source.');
    }
    if (result.next !== backupName) {
      setBackupName(result.next);
    }
    if (result.allowInitial !== allowInitialBackup) {
      setAllowInitialBackup(result.allowInitial);
    }
  }, [allowInitialBackup, backupName, backups, backupsLoaded]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Restore name is required');
      return;
    }
    if (!/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(name.trim())) {
      setError('Name must be a valid DNS-1123 label (lowercase alphanumeric and -)');
      return;
    }
    if (!backupName.trim()) {
      setError('Backup name is required');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const values: RestoreCreateInput = {
        name: name.trim(),
        backupName: backupName.trim(),
        includedNamespaces: includedNamespaces.commit(),
        excludedNamespaces: excludedNamespaces.commit(),
        restorePVs,
      };
      await onSubmit(values);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create restore');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper sx={{ padding: 4, borderRadius: 2 }} elevation={2}>
      <Typography variant="h5" gutterBottom fontWeight="bold" sx={{ marginBottom: 3 }}>
        Create Restore
      </Typography>

      {error && (
        <Box
          role="alert"
          sx={{
            backgroundColor: 'error.light',
            color: 'error.contrastText',
            padding: 2,
            borderRadius: 1,
            marginBottom: 3,
          }}
        >
          <Typography variant="body2">{error}</Typography>
        </Box>
      )}

      <form onSubmit={handleSubmit}>
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Restore Name"
              variant="outlined"
              value={name}
              onChange={e => setName(e.target.value)}
              required
              placeholder="e.g., shop-restore-1"
              disabled={loading}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            {backupsLoaded && backups.length > 0 ? (
              <FormControl fullWidth variant="outlined" required disabled={loading}>
                <InputLabel id="backup-name-label">Backup Source</InputLabel>
                <Select
                  labelId="backup-name-label"
                  id="backup-name"
                  value={backupName}
                  onChange={e => setBackupName(e.target.value)}
                  label="Backup Source"
                >
                  {backupName === '' && (
                    <MenuItem value="" disabled>
                      Select a backup
                    </MenuItem>
                  )}
                  {backups.map(b => (
                    <MenuItem key={b} value={b}>
                      {b}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            ) : backupsLoaded ? (
              <TextField
                fullWidth
                label="Backup Source"
                value=""
                disabled
                helperText="No restorable backups are available."
              />
            ) : (
              <TextField
                fullWidth
                required
                label="Backup Source"
                variant="outlined"
                value={backupName}
                onChange={e => setBackupName(e.target.value)}
                placeholder="Enter backup name"
                helperText={
                  backupLookupFailed
                    ? 'Could not load backups. Enter the backup name manually.'
                    : 'Loading backups…'
                }
                disabled={loading}
              />
            )}
          </Grid>

          <Grid item xs={12} md={6}>
            <FreeSoloMulti
              id="included-namespaces"
              label="Included Namespaces"
              placeholder="Select or type namespaces from the backup"
              options={namespaces}
              value={includedNamespaces.value}
              onChange={includedNamespaces.setValue}
              onInputChange={includedNamespaces.onInputChange}
              disabled={loading}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <FreeSoloMulti
              id="excluded-namespaces"
              label="Excluded Namespaces"
              placeholder="Select or type namespaces to exclude"
              options={namespaces}
              value={excludedNamespaces.value}
              onChange={excludedNamespaces.setValue}
              onInputChange={excludedNamespaces.onInputChange}
              disabled={loading}
            />
          </Grid>

          <Grid item xs={12} display="flex" alignItems="center">
            <FormControlLabel
              control={
                <Switch
                  checked={restorePVs}
                  onChange={e => setRestorePVs(e.target.checked)}
                  color="primary"
                  disabled={loading}
                />
              }
              label="Restore Persistent Volumes (PVs)"
            />
          </Grid>
        </Grid>

        <Box marginTop={4} display="flex" justifyContent="flex-end" gap={2}>
          <Button variant="outlined" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button variant="contained" color="primary" type="submit" disabled={loading}>
            {loading ? 'Creating…' : 'Create Restore'}
          </Button>
        </Box>
      </form>
    </Paper>
  );
}
