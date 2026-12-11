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
import { Link as RouterLink } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Typography, useTheme } from '@mui/material';

export function SettingsLink() {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <RouterLink
      routeName="pluginDetails"
      params={{ name: '@headlamp-k8s/app-catalog' }}
      tooltip={t('App-Catalog Settings')}
    >
      <Typography
        sx={{
          size: '1rem',
          marginLeft: '3rem',
          color: theme.palette.text.primary,
        }}
      >
        {t('Settings')}
      </Typography>
    </RouterLink>
  );
}
