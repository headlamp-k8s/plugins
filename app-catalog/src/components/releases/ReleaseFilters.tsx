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
import { Autocomplete, Box, TextField } from '@mui/material';
import { useEffect, useRef, useState } from 'react';

/** Props for the filter bar rendered in the releases list header. */
interface ReleaseFiltersProps {
  search: string;
  namespaceFilter: string;
  statusFilter: string;
  /** Namespace strings derived from the currently loaded releases, used to populate the dropdown. */
  availableNamespaces: string[];
  availableStatuses: string[];
  onSearchChange: (value: string) => void;
  onNamespaceFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
}

export function ReleaseFilters({
  search,
  namespaceFilter,
  statusFilter,
  availableNamespaces,
  availableStatuses,
  onSearchChange,
  onNamespaceFilterChange,
  onStatusFilterChange,
}: ReleaseFiltersProps) {
  const { t } = useTranslation();
  const [inputValue, setInputValue] = useState(search);
  const timeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    setInputValue(search);
  }, [search]);

  useEffect(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      onSearchChange(inputValue);
    }, 300);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [inputValue, onSearchChange]);

  return (
    <Box display="flex" gap={2} alignItems="center" flexWrap="wrap">
      <TextField
        sx={{
          width: { xs: '100%', sm: '200px', md: '250px' },
          margin: { xs: '0.5rem 0', sm: '0 1rem' },
        }}
        id="outlined-basic"
        label={t('Search')}
        value={inputValue}
        onChange={event => {
          setInputValue(event.target.value);
        }}
      />
      <Autocomplete
        sx={{ width: { xs: '100%', sm: '200px', md: '250px' } }}
        options={availableNamespaces}
        getOptionLabel={option => option || 'All'}
        value={namespaceFilter || null}
        onChange={(event, newValue) => {
          onNamespaceFilterChange(newValue || '');
        }}
        renderInput={params => <TextField {...params} label={t('Namespace')} size="small" />}
      />
      <Autocomplete
        sx={{ width: { xs: '100%', sm: '200px', md: '250px' } }}
        options={availableStatuses}
        value={statusFilter || null}
        onChange={(_, newValue) => onStatusFilterChange(newValue || '')}
        renderInput={params => <TextField {...params} label={t('Status')} size="small" />}
      />
    </Box>
  );
}
