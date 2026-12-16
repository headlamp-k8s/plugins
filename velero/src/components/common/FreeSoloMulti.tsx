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

import { Autocomplete, Chip, TextField } from '@mui/material';

type FreeSoloMultiProps = {
  id?: string;
  label: string;
  placeholder: string;
  options: string[];
  value: string[];
  disabled?: boolean;
  onChange: (next: string[]) => void;
  onInputChange: (text: string, reason: string) => void;
};

/** Multi-select that also accepts typed values, including names not in `options`. */
export default function FreeSoloMulti({
  id,
  label,
  placeholder,
  options,
  value,
  disabled,
  onChange,
  onInputChange,
}: FreeSoloMultiProps) {
  return (
    <Autocomplete
      multiple
      freeSolo
      autoSelect
      id={id}
      options={options}
      value={value}
      disabled={disabled}
      onChange={(_, next) => onChange(next)}
      onInputChange={(_, text, reason) => onInputChange(text, reason)}
      renderInput={params => (
        <TextField {...params} variant="outlined" label={label} placeholder={placeholder} />
      )}
      renderTags={(tags, getTagProps) =>
        tags.map((option, index) => (
          <Chip label={option} {...getTagProps({ index })} size="small" />
        ))
      }
    />
  );
}
