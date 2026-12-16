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
import { KubeCRD } from '@kinvolk/headlamp-plugin/lib/k8s/crd';
import { KubeObject } from '@kinvolk/headlamp-plugin/lib/k8s/KubeObject';
import { Tooltip, Typography } from '@mui/material';

interface StatusLabelProps {
  item: KubeObject;
}

export function getStatusText(item: KubeObject | KubeCRD): string {
  const ready = item?.jsonData?.status?.conditions?.find((c: any) => c.type === 'Ready');
  if (!ready) return '-';
  if (item?.jsonData?.spec?.suspend) return 'Suspended';
  if (ready.status === 'Unknown') return 'Reconciling…';
  if (ready.reason === 'DependencyNotReady') return 'Waiting';
  return ready.status === 'True' ? 'Ready' : 'Failed';
}

export default function StatusLabel(props: StatusLabelProps) {
  const { item } = props;
  const { t } = useTranslation();
  const ready = item?.jsonData?.status?.conditions?.find((c: any) => c.type === 'Ready');

  if (!ready) {
    return <span>-</span>;
  }

  const text = t(getStatusText(item));

  if (item?.jsonData?.spec?.suspend) {
    return <HLStatusLabel status="warning">{text}</HLStatusLabel>;
  }
  if (ready.status === 'Unknown') {
    return <HLStatusLabel status="warning">{text}</HLStatusLabel>;
  }

  if (ready.reason === 'DependencyNotReady') {
    return (
      <HLStatusLabel status={'warning'}>
        <Tooltip title={ready.message}>
          <Typography component="span">{text}</Typography>
        </Tooltip>
      </HLStatusLabel>
    );
  }

  const isReady = ready.status === 'True';
  return (
    <HLStatusLabel status={isReady ? 'success' : 'error'}>
      <Tooltip title={ready.message}>
        <Typography component="span">{text}</Typography>
      </Tooltip>
    </HLStatusLabel>
  );
}
