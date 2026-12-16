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

import { KubeObject, KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { kmeshRoutePaths } from '../utils/kmeshRoutes';
import {
  getWaypointCurrentStatus,
  getWaypointImage,
  type WaypointCondition,
} from './waypointUtils';

/** GatewayClass name used to identify KMesh Waypoints */
export const KMESH_WAYPOINT_GATEWAY_CLASS = 'kmesh-waypoint';

/**
 * Specification of a KMesh Waypoint (Gateway).
 * @see https://gateway-api.sigs.k8s.io/reference/api-types/gateway/
 */
export interface WaypointSpec {
  /** The GatewayClass used for this waypoint */
  gatewayClassName?: string;
}

/**
 * Represents a Kubernetes Gateway resource acting as a KMesh Waypoint.
 * @see https://kmesh.net/docs/application-layer/install_waypoint
 */
export interface KubeWaypoint extends KubeObjectInterface {
  /** Waypoint specification */
  spec?: WaypointSpec;
  /** Waypoint status including Gateway API conditions */
  status?: {
    conditions?: WaypointCondition[];
  };
}

export class Waypoint extends KubeObject<KubeWaypoint> {
  static kind = 'Gateway';
  static apiName = 'gateways';
  static apiVersion = 'gateway.networking.k8s.io/v1';
  static isNamespaced = true;

  static get detailsRoute() {
    return kmeshRoutePaths.waypointDetail;
  }

  get spec() {
    return this.jsonData.spec;
  }

  get status() {
    return this.jsonData.status;
  }

  get image() {
    return getWaypointImage(this.metadata?.annotations);
  }

  get currentStatus() {
    return getWaypointCurrentStatus(this.status?.conditions);
  }
}
