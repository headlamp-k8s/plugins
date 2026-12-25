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

import {
  registerDetailsViewSection,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import type { ComponentType } from 'react';
import AuthzPolicies from './components/daemon/AuthzPolicies';
import EbpfMaps from './components/daemon/EbpfMaps';
import HealthDashboard from './components/daemon/HealthDashboard';
import ObservabilityPanel from './components/daemon/ObservabilityPanel';
import XdsConfigDump from './components/daemon/XdsConfigDump';
import NamespaceEnrollment from './components/namespace/NamespaceEnrollment';
import KmeshNodeInfoDetail from './components/nodeinfo/Detail';
import KmeshNodeInfoList from './components/nodeinfo/List';
import WaypointDetail from './components/waypoints/Detail';
import WaypointList from './components/waypoints/List';
import { registerKmeshMapExtensions } from './mapRegistration';
import { kmeshRouteNames, kmeshRoutePaths } from './utils/kmeshRoutes';

/**
 * Configuration for registering a new KMesh resource view in Headlamp.
 */
interface KmeshResourceRegistration {
  /** Name of the sidebar section to group the resource under */
  sidebarName: string;
  /** Label for the resource in the sidebar */
  label: string;
  /** URL path for the list view */
  listPath: string;
  /** URL path for the detail view */
  detailPath: string;
  /** Route name identifier for the list view */
  listRouteName: string;
  /** Route name identifier for the detail view */
  detailRouteName: string;
  /** React component rendered for the list view */
  ListComponent: ComponentType<Record<string, never>>;
  /** React component rendered for the detail view */
  DetailComponent: ComponentType<Record<string, never>>;
}

function registerKmeshResource(config: KmeshResourceRegistration) {
  const {
    sidebarName,
    label,
    listPath,
    detailPath,
    listRouteName,
    detailRouteName,
    ListComponent,
    DetailComponent,
  } = config;

  registerSidebarEntry({
    parent: 'kmesh',
    name: sidebarName,
    label,
    url: listPath,
  });

  registerRoute({
    path: listPath,
    sidebar: sidebarName,
    name: listRouteName,
    exact: true,
    component: () => <ListComponent />,
  });

  registerRoute({
    path: detailPath,
    sidebar: sidebarName,
    name: detailRouteName,
    exact: true,
    component: () => <DetailComponent />,
  });
}

// Parent sidebar entry
registerSidebarEntry({
  parent: null,
  name: 'kmesh',
  label: 'KMesh',
  icon: 'mdi:vector-triangle',
  url: kmeshRoutePaths.waypointsList,
});

const kmeshResources: KmeshResourceRegistration[] = [
  {
    sidebarName: 'kmesh-waypoints',
    label: 'Waypoints',
    listPath: kmeshRoutePaths.waypointsList,
    detailPath: kmeshRoutePaths.waypointDetail,
    listRouteName: kmeshRouteNames.waypointsList,
    detailRouteName: kmeshRouteNames.waypointDetail,
    ListComponent: WaypointList,
    DetailComponent: WaypointDetail,
  },
  {
    sidebarName: 'kmesh-node-security',
    label: 'Node Security',
    listPath: kmeshRoutePaths.nodeInfoList,
    detailPath: kmeshRoutePaths.nodeInfoDetail,
    listRouteName: kmeshRouteNames.nodeInfoList,
    detailRouteName: kmeshRouteNames.nodeInfoDetail,
    ListComponent: KmeshNodeInfoList,
    DetailComponent: KmeshNodeInfoDetail,
  },
];

kmeshResources.forEach(registerKmeshResource);

// xDS Config Dump viewer (Single Route — tabs are internal to the component)
registerSidebarEntry({
  parent: 'kmesh',
  name: 'kmesh-xds-config',
  label: 'xDS Config Dump',
  url: kmeshRoutePaths.xdsConfigDump,
});

registerRoute({
  path: kmeshRoutePaths.xdsConfigDump,
  sidebar: 'kmesh-xds-config',
  name: kmeshRouteNames.xdsConfigDump,
  exact: true,
  component: () => <XdsConfigDump />,
});

// Health Dashboard (Single Route)
registerSidebarEntry({
  parent: 'kmesh',
  name: 'kmesh-health',
  label: 'Daemon Health',
  url: kmeshRoutePaths.healthDashboard,
});

registerRoute({
  path: kmeshRoutePaths.healthDashboard,
  sidebar: 'kmesh-health',
  name: kmeshRouteNames.healthDashboard,
  exact: true,
  component: () => <HealthDashboard />,
});

// Observability Panel
registerSidebarEntry({
  parent: 'kmesh',
  name: 'kmesh-observability',
  label: 'Observability',
  url: kmeshRoutePaths.observability,
});

registerRoute({
  path: kmeshRoutePaths.observability,
  sidebar: 'kmesh-observability',
  name: kmeshRouteNames.observability,
  exact: true,
  component: () => <ObservabilityPanel />,
});

// Authz Policies Viewer
registerSidebarEntry({
  parent: 'kmesh',
  name: 'kmesh-authz-policies',
  label: 'Auth Policies',
  url: kmeshRoutePaths.authzPolicies,
});

registerRoute({
  path: kmeshRoutePaths.authzPolicies,
  sidebar: 'kmesh-authz-policies',
  name: kmeshRouteNames.authzPolicies,
  exact: true,
  component: () => <AuthzPolicies />,
});

// eBPF Map Viewer
registerSidebarEntry({
  parent: 'kmesh',
  name: 'kmesh-ebpf-maps',
  label: 'eBPF Maps',
  url: kmeshRoutePaths.ebpfMaps,
});

registerRoute({
  path: kmeshRoutePaths.ebpfMaps,
  sidebar: 'kmesh-ebpf-maps',
  name: kmeshRouteNames.ebpfMaps,
  exact: true,
  component: () => <EbpfMaps />,
});

// Register Namespace Enrollment section in the details view
registerDetailsViewSection(NamespaceEnrollment);

// Traffic Map: Namespace -> Waypoint -> Service, into Headlamp's shared Map view
registerKmeshMapExtensions();
