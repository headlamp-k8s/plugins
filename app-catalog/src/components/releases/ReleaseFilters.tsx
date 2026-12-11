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
import { TextField } from '@mui/material';
import { useEffect, useRef, useState } from 'react';

/** Props for the filter bar rendered in the releases list header. */
interface ReleaseFiltersProps {
  nameFilter: string;
  onNameFilterChange: (value: string) => void;
}

export function ReleaseFilters({ nameFilter, onNameFilterChange }: ReleaseFiltersProps) {
  const { t } = useTranslation();
  const [inputValue, setInputValue] = useState(nameFilter);
  const timeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    setInputValue(nameFilter);
  }, [nameFilter]);

  useEffect(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      onNameFilterChange(inputValue);
    }, 300);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [inputValue, onNameFilterChange]);

  return (
    <TextField
      sx={{ width: { xs: '100%', sm: '200px', md: '250px' } }}
      id="outlined-basic"
      label={t('Search')}
      size="small"
      value={inputValue}
      onChange={event => {
        setInputValue(event.target.value);
      }}
    />
  );
}
