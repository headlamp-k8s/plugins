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

import { getPercentStr, getResourceStr } from '@kinvolk/headlamp-plugin/lib/Utils';
import { Typography } from '@mui/material';
import type { TFunction } from 'i18next';

export const CPUtooltip = (used: number, limit: number, t: TFunction) => {
  const percent = limit > 0 ? getPercentStr(used, limit) : t('No limit set');

  return (
    <Typography>
      {used} {limit > 0 ? t('of {{limit}} ({{percent}})', { limit, percent }) : t('No limit set')}
    </Typography>
  );
};

export const Memorytooltip = (used: number, limit: number, t: TFunction) => {
  const percentage = limit > 0 ? getPercentStr(used, limit) : t('No limit set');

  return (
    <Typography>
      {getResourceStr(used, 'memory')}{' '}
      {limit > 0
        ? t('of {{limit}} ({{percentage}})', {
            limit: getResourceStr(limit, 'memory'),
            percentage,
          })
        : t('(No memory limit)')}
    </Typography>
  );
};
