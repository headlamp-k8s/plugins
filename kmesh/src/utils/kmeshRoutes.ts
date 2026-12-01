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

/**
 * Route name identifiers used by Headlamp router for KMesh views.
 */
export const kmeshRouteNames = {
  waypointsList: 'kmesh-waypoints-list',
  waypointDetail: 'kmesh-waypoint-detail',
  /** xDS Config Dump viewer (kernel-native / ADS mode) */
  xdsConfigDump: 'kmesh-xds-config-dump',
  healthDashboard: 'kmesh-health-dashboard',
  observability: 'kmesh-observability',
  authzPolicies: 'kmesh-authz-policies',
  /** eBPF Map Viewer (dual-engine / workload mode) */
  ebpfMaps: 'kmesh-ebpf-maps',
  /** KmeshNodeInfo CRD — per-node IPsec security state */
  nodeInfoList: 'kmesh-nodeinfo-list',
  nodeInfoDetail: 'kmesh-nodeinfo-detail',
} as const;

/**
 * Route paths for KMesh views.
 */
export const kmeshRoutePaths = {
  waypointsList: '/kmesh/waypoints',
  waypointDetail: '/kmesh/waypoints/:namespace/:name',
  /** xDS Config Dump viewer — surfaces clusters, listeners, and routes from
   *  the kernel-native (ADS) daemon config dump endpoint. */
  xdsConfigDump: '/kmesh/xds-config',
  healthDashboard: '/kmesh/health',
  observability: '/kmesh/observability',
  authzPolicies: '/kmesh/authz-policies',
  /** eBPF Map Viewer — surfaces live kernel BPF maps (backends, frontends,
   *  services, endpoints, workload policies) from the dual-engine daemon. */
  ebpfMaps: '/kmesh/ebpf-maps',
  /** KmeshNodeInfo CRD — per-node IPsec security state */
  nodeInfoList: '/kmesh/node-security',
  nodeInfoDetail: '/kmesh/node-security/:namespace/:name',
} as const;
