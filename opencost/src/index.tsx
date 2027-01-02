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
import { getCluster, getClusterGroup } from '@kinvolk/headlamp-plugin/lib/Utils';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { useCallback, useEffect, useRef, useState } from 'react';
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

const openCostDataCache = new Map<string, any>();
const costDataKey = (cluster: string, resourceType: string) => `${cluster}\0${resourceType}`;

const useOpenCostData = () => {
  const [data, setData] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState<Set<string>>(() => new Set());
  const [revision, setRevision] = useState(0);
  const dataRef = useRef<Record<string, any>>({});
  const loadingRef = useRef<Set<string>>(new Set());
  const generationRef = useRef(0);
  const lastRefreshRef = useRef<{ adminSettings: unknown; activeCluster: unknown }>();
  const refresh = useCallback((adminSettings: unknown, activeCluster: unknown) => {
    if (
      lastRefreshRef.current?.adminSettings === adminSettings &&
      lastRefreshRef.current?.activeCluster === activeCluster
    ) {
      return;
    }
    lastRefreshRef.current = { adminSettings, activeCluster };
    generationRef.current += 1;
    dataRef.current = {};
    loadingRef.current = new Set();
    openCostDataCache.clear();
    setData({});
    setLoading(new Set());
    setRevision(current => current + 1);
  }, []);
  const request = useCallback((cluster: string, resourceType: string) => {
    const key = costDataKey(cluster, resourceType);
    if (loadingRef.current.has(key) || dataRef.current[key] !== undefined) {
      return;
    }
    loadingRef.current.add(key);
    setLoading(new Set(loadingRef.current));
    const generation = generationRef.current;
    void (async () => {
      // Store null when there is no OpenCost service or the request fails, so
      // the cells show N/A instead of loading forever.
      let result = null;
      try {
        const [namespace, serviceName] = await getServiceDetails(cluster);
        if (namespace && serviceName) {
          result = await fetchOpencostData(
            namespace,
            serviceName,
            getDisplayTimespan(cluster),
            resourceType,
            true,
            cluster
          );
        }
      } catch (error) {
        console.error('Failed to fetch OpenCost data', error);
      }
      if (generation !== generationRef.current) return;
      openCostDataCache.set(key, result);
      dataRef.current = { ...dataRef.current, [key]: result };
      setData(dataRef.current);
      loadingRef.current.delete(key);
      setLoading(new Set(loadingRef.current));
    })();
  }, []);

  return {
    data,
    loading,
    request,
    refresh,
    revision,
  };
};

const useSharedData = () => useBetween(useOpenCostData);

function OpenCostData(props: { resource; resourceType }) {
  const activeCluster = K8s.useCluster();
  const adminSettings = useSelector((state: any) => state.adminSettings);
  const { resource, resourceType } = props;
  const cluster = resource.cluster ?? activeCluster ?? '';
  const { data, loading, request, refresh, revision } = useSharedData();
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const previousRefreshInput = useRef({ adminSettings, activeCluster });

  useEffect(() => {
    if (
      previousRefreshInput.current.adminSettings === adminSettings &&
      previousRefreshInput.current.activeCluster === activeCluster
    ) {
      return;
    }
    previousRefreshInput.current = { adminSettings, activeCluster };
    refreshRef.current(adminSettings, activeCluster);
  }, [activeCluster, adminSettings]);

  const key = costDataKey(cluster, resourceType);
  useEffect(() => {
    if (cluster && isEnabledInListView(cluster)) {
      request(cluster, resourceType);
    }
  }, [cluster, request, resourceType, revision]);
  if (!cluster || !isEnabledInListView(cluster)) {
    return null;
  }
  if (loading.has(key) || data[key] === undefined) {
    return <>{`...`}</>;
  } else {
    const totalCost = data[key]?.data[0]?.[resource.jsonData?.metadata?.name]?.totalCost ?? 0;
    return <>{totalCost ? `${getDisplayCurrency(cluster)} ${totalCost}` : 'N/A'}</>;
  }
}

function getCost(value): number {
  return typeof value === 'number' && !isNaN(value) ? value : 0;
}

registerResourceTableColumnsProcessor(function processor({ id, columns }) {
  const activeCluster = getCluster() ?? undefined;
  const selectedClusters = getClusterGroup(activeCluster ? [activeCluster] : []);
  const showCostColumn = (selectedClusters.length > 0 ? selectedClusters : [activeCluster])
    .filter(Boolean)
    .some(cluster => isEnabledInListView(cluster));
  if (showCostColumn && acceptedList.includes(id)) {
    const filteredColumns = (columns as ResourceTableColumn<AcceptedTypes>[]).filter(
      col => col.id !== 'opencost'
    );
    const column = {
      id: 'opencost',
      label: 'Cost',
      render: resource => {
        return <OpenCostData resource={resource} resourceType={resourceTypeFromId(id)} />;
      },
      sort: (a, b) => {
        const totalCostA = getCost(
          openCostDataCache.get(
            costDataKey(a.cluster ?? activeCluster ?? '', resourceTypeFromId(id))
          )?.data[0]?.[a.jsonData?.metadata?.name]?.totalCost
        );
        const totalCostB = getCost(
          openCostDataCache.get(
            costDataKey(b.cluster ?? activeCluster ?? '', resourceTypeFromId(id))
          )?.data[0]?.[b.jsonData?.metadata?.name]?.totalCost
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
