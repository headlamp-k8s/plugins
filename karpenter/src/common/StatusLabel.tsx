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
import { StatusLabel as HLStatusLabel } from '@kinvolk/headlamp-plugin/lib/components/common';
import { KubeObject } from '@kinvolk/headlamp-plugin/lib/lib/k8s/cluster';
import { Tooltip } from '@mui/material';

interface StatusLabelProps {
  item: KubeObject;
  conditionType?: string;
}

export function StatusLabel({ item, conditionType = 'Ready' }: StatusLabelProps) {
  const { t } = useTranslation();
  const condition = item?.jsonData?.status?.conditions?.find(c => c.type === conditionType);

  if (!condition) {
    return <span>-</span>;
  }

  if (item?.jsonData?.spec?.suspend) {
    return <HLStatusLabel status="warning">{t('Suspended')}</HLStatusLabel>;
  }
  if (condition.status === 'Unknown') {
    return <HLStatusLabel status="warning">{t('Reconciling…')}</HLStatusLabel>;
  }

  if (condition.reason === 'DependencyNotReady') {
    return (
      <HLStatusLabel status={'warning'}>
        <Tooltip title={condition.message}>
          <div>{t('Waiting')}</div>
        </Tooltip>
      </HLStatusLabel>
    );
  }

  const isReady = condition.status === 'True';
  return (
    <HLStatusLabel status={isReady ? 'success' : 'error'}>
      <Tooltip title={condition.message}>
        <div>{isReady ? t('Ready') : t('Failed')}</div>
      </Tooltip>
    </HLStatusLabel>
  );
}
