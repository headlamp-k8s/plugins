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
import { Box, IconButton, Typography } from '@mui/material';
import { useTheme } from '@mui/material';

interface BulkActionsToolbarProps {
  selectedCount: number;
  onDelete: () => void;
}

export function BulkActionsToolbar({ selectedCount, onDelete }: BulkActionsToolbarProps) {
  const theme = useTheme();

  if (selectedCount === 0) {
    return null;
  }

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 16px',
        backgroundColor: theme.palette.action.hover,
        borderRadius: '4px',
        marginBottom: '16px',
      }}
    >
      <Typography variant="body2">
        {selectedCount} {selectedCount === 1 ? 'release selected' : 'releases selected'}
      </Typography>
      <IconButton
        onClick={onDelete}
        size="small"
        aria-label="Delete selected releases"
        color="error"
      >
        <Icon icon="mdi:delete" />
      </IconButton>
    </Box>
  );
}
