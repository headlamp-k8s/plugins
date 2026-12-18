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
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { useId } from 'react';
import { useCatalogMode } from '../../aks';
import {
  configStore,
  isPluginCatalogSettingDisabled,
  isPluginCatalogSettingHidden,
  PluginCatalogConfig,
  usePluginCatalogConfig,
} from '../../config';

type SettingsRow = {
  key: keyof PluginCatalogConfig;
  name: string;
  description?: string;
};

export function Settings() {
  const data = usePluginCatalogConfig();
  const { t } = useTranslation();
  const id = useId();
  const aksMode = useCatalogMode() === 'aks';

  const allRows: SettingsRow[] = aksMode
    ? [
        {
          key: 'displayOnlyAksOptimizedPlugins',
          name: t('Display only AKS optimized Plugins'),
        },
      ]
    : [
        {
          key: 'displayOnlyOfficialPlugins',
          name: t('Display only official plugins'),
          description: t('Show only official packages from Artifact Hub.'),
        },
        {
          key: 'displayOnlyVerifiedPlugins',
          name: t('Display only verified plugins'),
          description: t('Show only packages from verified publishers on Artifact Hub.'),
        },
      ];
  const settingsRows = allRows.filter(row => !isPluginCatalogSettingHidden(row.key));

  return (
    <Paper variant="outlined" sx={{ mt: 2, px: 2 }}>
      {settingsRows.map(row => (
        <Box
          component="label"
          htmlFor={`${id}-${row.key}`}
          key={row.key}
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            alignItems: 'center',
            gap: 2,
            py: 1.5,
            cursor: 'pointer',
            '&:not(:last-child)': {
              borderBottom: '1px solid',
              borderColor: 'divider',
            },
          }}
        >
          <Box component="span">
            <Typography component="span" id={`${id}-${row.key}-label`} sx={{ display: 'block' }}>
              {row.name}
            </Typography>
            {row.description && (
              <Typography
                component="span"
                id={`${id}-${row.key}-description`}
                variant="body2"
                color="text.secondary"
                sx={{ display: 'block' }}
              >
                {row.description}
              </Typography>
            )}
          </Box>
          <Switch
            checked={data?.[row.key] ?? true}
            disabled={isPluginCatalogSettingDisabled(row.key)}
            inputProps={{
              id: `${id}-${row.key}`,
              'aria-labelledby': `${id}-${row.key}-label`,
              'aria-describedby': row.description ? `${id}-${row.key}-description` : undefined,
            }}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              configStore.update({ [row.key]: event.target.checked })
            }
          />
        </Box>
      ))}
    </Paper>
  );
}
