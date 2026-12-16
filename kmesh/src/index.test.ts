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

import { describe, expect, it } from 'vitest';
import { kmeshRouteNames, kmeshRoutePaths } from './utils/kmeshRoutes';

describe('Kmesh Routes', () => {
  it('should define waypoint and health routes correctly', () => {
    expect(kmeshRoutePaths.waypointsList).toBe('/kmesh/waypoints');
    expect(kmeshRoutePaths.waypointDetail).toBe('/kmesh/waypoints/:namespace/:name');
    expect(kmeshRoutePaths.healthDashboard).toBe('/kmesh/health');
  });

  it('should define the xDS config dump route correctly', () => {
    expect(kmeshRoutePaths.xdsConfigDump).toBe('/kmesh/xds-config');
    expect(kmeshRouteNames.xdsConfigDump).toBe('kmesh-xds-config-dump');
  });

  it('should define the observability route correctly', () => {
    expect(kmeshRoutePaths.observability).toBe('/kmesh/observability');
    expect(kmeshRouteNames.observability).toBe('kmesh-observability');
  });

  it('should define the authz policies route correctly', () => {
    expect(kmeshRoutePaths.authzPolicies).toBe('/kmesh/authz-policies');
    expect(kmeshRouteNames.authzPolicies).toBe('kmesh-authz-policies');
  });

  it('should define the KmeshNodeInfo (Node Security) routes correctly', () => {
    expect(kmeshRoutePaths.nodeInfoList).toBe('/kmesh/node-security');
    expect(kmeshRoutePaths.nodeInfoDetail).toBe('/kmesh/node-security/:namespace/:name');
    expect(kmeshRouteNames.nodeInfoList).toBe('kmesh-nodeinfo-list');
    expect(kmeshRouteNames.nodeInfoDetail).toBe('kmesh-nodeinfo-detail');
  });
});
