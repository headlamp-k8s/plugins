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

import './loader.css';
import { Icon } from '@iconify/react';
import {
  K8s,
  registerDetailsViewHeaderAction,
  registerDetailsViewSectionsProcessor,
  registerPluginSettings,
  registerResourceTableColumnsProcessor,
} from '@kinvolk/headlamp-plugin/lib';
import { ResourceTableColumn } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import type Deployment from '@kinvolk/headlamp-plugin/lib/K8s/deployment';
import type Namespace from '@kinvolk/headlamp-plugin/lib/K8s/namespace';
import type Node from '@kinvolk/headlamp-plugin/lib/K8s/node';
import type Pod from '@kinvolk/headlamp-plugin/lib/K8s/pod';
import type Service from '@kinvolk/headlamp-plugin/lib/K8s/service';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useBetween } from 'use-between';
import { OpencostDetailSection } from './detail';
import { fetchOpencostData } from './request';
import { Settings } from './settings';
import {
  getDisplayCurrency,
  getDisplayTimespan,
  getServiceDetails,
  hasSchemaSettingsAPI,
  isEnabledInListView,
} from './utils';

function IconAction() {
  const handleClick = event => {
    event.preventDefault();
    const targetElement = document.getElementById('opencost-plugin-cost-section');
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'auto' });
    }
  };

  return (
    <Tooltip title={'Cost'}>
      <IconButton onClick={handleClick} aria-label={'Cost'} aria-haspopup="true">
        <Icon icon="mdi:cash-register" />
      </IconButton>
    </Tooltip>
  );
}

registerDetailsViewHeaderAction(IconAction);

// Older Headlamp releases do not render package schemas. Keep the legacy
// component registered only on those hosts; the new host generates the form.
if (!hasSchemaSettingsAPI()) {
  registerPluginSettings('@headlamp-k8s/opencost', Settings, true);
}

registerDetailsViewSectionsProcessor(function addSubheaderSection(resource, sections) {
  if (
    resource?.kind === 'Pod' ||
    resource?.kind === 'Node' ||
    resource?.kind === 'Namespace' ||
    resource?.kind === 'Service' ||
    resource?.kind === 'Deployment'
  ) {
    sections.push({
      id: 'Opencost-' + resource.kind,
      section: <OpencostDetailSection resource={resource} type={resource?.kind.toLowerCase()} />,
    });
  }

  return sections;
});

const acceptedList = [
  'headlamp-pods',
  'headlamp-nodes',
  'headlamp-namespaces',
  'headlamp-services',
  'headlamp-deployments',
];

type AcceptedTypes = Pod | Node | Namespace | Service | Deployment;

function resourceTypeFromId(id: string) {
  switch (id) {
    case 'headlamp-pods':
      return 'pod';
    case 'headlamp-nodes':
      return 'node';
    case 'headlamp-namespaces':
      return 'namespace';
    case 'headlamp-services':
      return 'service';
    case 'headlamp-deployments':
      return 'deployment';
    default:
      return '';
  }
}

let openCostDataCache = null;

const useOpenCostData = () => {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState<boolean | null>(null);
  const [resourceType, setResourceType] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(current => current + 1), []);

  useEffect(() => {
    if (!isEnabledInListView() || resourceType === '') {
      setData(null);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const fetchData = async () => {
      const [namespace, serviceName] = await getServiceDetails();
      const result = await fetchOpencostData(
        namespace,
        serviceName,
        getDisplayTimespan(),
        resourceType,
        true
      );
      openCostDataCache = result;
      setData(result);
      setIsLoading(false);
    };

    fetchData();
  }, [resourceType, revision]);

  return {
    data,
    isLoading,
    sharedResourceType: resourceType,
    setResourceType,
    refresh,
  };
};

const useSharedData = () => useBetween(useOpenCostData);

function OpenCostData(props: { resource; resourceType }) {
  const cluster = K8s.useCluster();
  const adminSettings = useSelector((state: any) => state.adminSettings);
  const { resource, resourceType } = props;
  const { data, isLoading, sharedResourceType, setResourceType, refresh } = useSharedData();

  useEffect(() => {
    refresh();
  }, [adminSettings, cluster, refresh]);

  if (!isEnabledInListView(cluster ?? undefined)) {
    return null;
  }
  if (resourceType !== sharedResourceType && (isLoading === null || isLoading === false)) {
    setResourceType(resourceType);
  } else if (isLoading) {
    return <>{`...`}</>;
  } else {
    const totalCost = data?.data[0]?.[resource.jsonData?.metadata?.name]?.totalCost ?? 0;
    return <>{totalCost ? `${getDisplayCurrency(cluster ?? undefined)} ${totalCost}` : 'N/A'}</>;
  }
}

function getCost(value): number {
  return typeof value === 'number' && !isNaN(value) ? value : 0;
}

registerResourceTableColumnsProcessor(function processor({ id, columns }) {
  if (isEnabledInListView() && acceptedList.includes(id)) {
    const filteredColumns = (columns as ResourceTableColumn<AcceptedTypes>[]).filter(
      col => col.id !== 'opencost'
    );
    const column = {
      id: 'opencost',
      label: `Cost (${getDisplayTimespan()})`,
      render: resource => {
        return <OpenCostData resource={resource} resourceType={resourceTypeFromId(id)} />;
      },
      sort: (a, b) => {
        const totalCostA = getCost(
          openCostDataCache?.data[0]?.[a.jsonData?.metadata?.name]?.totalCost
        );
        const totalCostB = getCost(
          openCostDataCache?.data[0]?.[b.jsonData?.metadata?.name]?.totalCost
        );
        return totalCostA - totalCostB;
      },
      disableFiltering: true,
      show: true,
    } as unknown as ResourceTableColumn<AcceptedTypes>;
    filteredColumns.splice(filteredColumns.length - 1, 0, column);

    return filteredColumns as typeof columns;
  }
  return columns;
});
