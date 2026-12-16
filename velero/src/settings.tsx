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

import { NameValueTable } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import { DEFAULT_VELERO_NAMESPACE } from './config';

/** Headlamp plugin settings UI for the Velero namespace. */
export function Settings(props: {
  data?: { veleroNamespace?: string };
  onDataChange: (data: { veleroNamespace?: string }) => void;
}) {
  const { data, onDataChange } = props;

  return (
    <Box width="80%">
      <NameValueTable
        rows={[
          {
            name: 'Velero namespace',
            value: (
              <TextField
                fullWidth
                label="Velero namespace"
                inputProps={{ 'aria-label': 'Velero namespace' }}
                helperText="Namespace where Velero Schedule, Backup, and Restore CRs are stored"
                defaultValue={data?.veleroNamespace ?? DEFAULT_VELERO_NAMESPACE}
                onChange={event => onDataChange({ ...data, veleroNamespace: event.target.value })}
                variant="standard"
              />
            ),
          },
        ]}
      />
    </Box>
  );
}
