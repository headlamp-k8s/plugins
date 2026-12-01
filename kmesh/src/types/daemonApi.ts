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
 * TypeScript types for the Kmesh Daemon Admin API (port 15200).
 *
 * These mirror the Go structs defined in:
 *   - kmesh.net/kmesh/pkg/status/api.go
 *   - kmesh.net/kmesh/pkg/status/status_server.go
 *
 * Endpoint reference:
 *   GET  /version                              → KmeshVersion
 *   GET  /debug/ready                          → string ("OK")
 *   GET  /debug/loggers[?name=<logger>]        → string[] | LoggerInfo
 *   POST /debug/loggers                        → (body: LoggerInfo)
 *   GET  /debug/config_dump/kernel-native      → ConfigDump (ADS / kernel-native mode)
 *   GET  /debug/config_dump/dual-engine        → WorkloadDump (workload / dual-engine mode)
 *   GET  /debug/config_dump/bpf/kernel-native  → (BPF map dump, ADS mode)
 *   GET  /debug/config_dump/bpf/dual-engine    → WorkloadBpfDump
 *   POST /accesslog?enable=<bool>
 *   POST /monitoring?enable=<bool>
 *   POST /workload_metrics?enable=<bool>
 *   POST /connection_metrics?enable=<bool>
 *   POST /authz?enable=<bool>
 */

// ---------------------------------------------------------------------------
// /version
// ---------------------------------------------------------------------------

export interface KmeshVersion {
  /** Version string of the Kmesh daemon build (as reported in `gitVersion`). */
  gitVersion?: string;
  /** Git commit hash of the build */
  gitCommit?: string;
  /** Legacy: The semantic version of the Kmesh daemon */
  version?: string;
  /** Legacy: Git commit hash of the build */
  gitRevision?: string;
  /** Git branch of the build */
  gitBranch: string;
  /** Timestamp when the daemon was built */
  buildTime: string;
  /** Go runtime version used for the build */
  goVersion: string;
  /** Operating system of the build */
  os: string;
  /** Architecture of the build (e.g., amd64, arm64) */
  arch: string;
}

// ---------------------------------------------------------------------------
// /debug/loggers
// ---------------------------------------------------------------------------

export interface LoggerInfo {
  /** Name of the logger component */
  name: string;
  /** Current logging level (e.g., info, debug, error) */
  level: string;
}

// ---------------------------------------------------------------------------
// /debug/config_dump/dual-engine  (workload / dual-engine mode)
// ---------------------------------------------------------------------------

export interface Locality {
  /** Region of the locality */
  region?: string;
  /** Zone of the locality */
  zone?: string;
  /** Subzone of the locality */
  subzone?: string;
}

export interface ApplicationTunnel {
  /** Tunnel protocol (e.g., HBONE) */
  protocol: string;
  /** Port used for the application tunnel */
  port?: number;
}

/**
 * Represents a single workload endpoint configured in the daemon.
 * Mapped from kmesh/pkg/status/api.go
 */
export interface DaemonWorkload {
  /** Unique identifier for the workload (e.g., pod UID) */
  uid?: string;
  /** List of IP addresses associated with this workload */
  addresses: string[];
  /** Optional waypoint proxy address assigned to this workload */
  waypoint?: string;
  /** Traffic protocol used by the workload (e.g., HTTP, TCP) */
  protocol: string;
  /** Name of the pod or workload instance */
  name: string;
  /** Kubernetes namespace where the workload resides */
  namespace: string;
  /** Service account associated with the workload */
  serviceAccount: string;
  /** Name of the parent workload (e.g., Deployment name) */
  workloadName: string;
  /** Type of the parent workload (e.g., Deployment, DaemonSet) */
  workloadType: string;
  /** Canonical name used for telemetry and routing */
  canonicalName: string;
  /** Canonical revision used for telemetry and routing */
  canonicalRevision: string;
  /** ID of the cluster where the workload is running */
  clusterId: string;
  /** Trust domain for mTLS identity */
  trustDomain?: string;
  /** Locality information (region, zone, subzone) */
  locality?: Locality;
  /** Name of the node where the workload is scheduled */
  node: string;
  /** Network identifier for the workload */
  network?: string;
  /** Current operational status of the workload */
  status: string;
  /** Configuration for application-level tunneling (e.g., HBONE) */
  applicationTunnel?: ApplicationTunnel;
  /** List of service names associated with this workload */
  services?: string[];
  /** List of authorization policy names applied to this workload */
  authorizationPolicies?: string[];
}

/** Network port mapping for a service. */
export interface Port {
  /** The port exposed by the service */
  servicePort: number;
  /** The underlying target port on the pods */
  targetPort: number;
}

/** Load balancing configuration for a service. */
export interface LoadBalancer {
  /** Load balancing algorithm/mode */
  mode: string;
  /** Routing preferences for traffic distribution */
  routingPreferences: string[];
}

/** Waypoint proxy configuration for a service. */
export interface DaemonWaypoint {
  /** Destination address of the waypoint proxy */
  destination: string;
}

/**
 * Represents a Kubernetes service as seen by the Kmesh daemon.
 * Mapped from kmesh/pkg/status/api.go
 */
export interface DaemonService {
  /** Name of the Kubernetes service */
  name: string;
  /** Namespace where the service is defined */
  namespace: string;
  /** Fully qualified hostname of the service */
  hostname: string;
  /** Virtual IPs (ClusterIPs) assigned to the service */
  vips: string[];
  /** List of port mappings for the service */
  ports: Port[];
  /** Load balancing configuration and preferences */
  loadBalancer?: LoadBalancer;
  /** Waypoint proxy configuration assigned to handle traffic for this service */
  waypoint?: DaemonWaypoint;
}

/**
 * Opaque rule for authorization, mirrors security.Rule proto.
 */
export interface SecurityRule {
  // Opaque — mirrors security.Rule proto; keep as unknown for now
  [key: string]: unknown;
}

/**
 * Represents an AuthorizationPolicy enforced by the Kmesh daemon.
 * Mapped from kmesh/pkg/status/api.go
 */
export interface DaemonAuthorizationPolicy {
  /** Name of the AuthorizationPolicy resource */
  name: string;
  /** Namespace where the policy is defined */
  namespace: string;
  /** Scope of the policy (e.g., global, namespace, workload) */
  scope: string;
  /** Action taken when rules match (ALLOW, DENY, CUSTOM, AUDIT) */
  action: string;
  /** List of rules evaluated by the policy */
  rules: SecurityRule[];
}

/** Response shape for GET /debug/config_dump/dual-engine */
export interface WorkloadDump {
  workloads: DaemonWorkload[];
  services: DaemonService[];
  policies: DaemonAuthorizationPolicy[];
}

// ---------------------------------------------------------------------------
// /debug/config_dump/bpf/dual-engine  (BPF map dump, workload mode)
// ---------------------------------------------------------------------------

export interface BpfServiceValue {
  /** Number of endpoints associated with this service */
  endpointCount: string;
  /** Load balancing policy applied to the service */
  lbPolicy: string;
  /** Service port */
  servicePort?: string;
  /** Target port */
  targetPort?: string;
  /** Address of the waypoint proxy handling this service */
  waypointAddr?: string;
  /** Port of the waypoint proxy */
  waypointPort?: number;
}

export interface BpfBackendValue {
  /** IP address of the backend endpoint */
  ip: string;
  /** Number of services pointing to this backend */
  serviceCount: number;
  /** List of service names this backend belongs to */
  services: string[];
  /** Address of the waypoint proxy for this backend */
  waypointAddr?: string;
  /** Port of the waypoint proxy */
  waypointPort?: number;
}

export interface BpfFrontendValue {
  /** Frontend IP address (VIP or pod IP) — the routing table key */
  ip?: string;
  /** Upstream identifier for the frontend (service or backend ID) */
  upstreamId?: string;
}

export interface BpfWorkloadPolicyValue {
  /** List of policy identifiers applied to the workload */
  policyIds?: string[];
}

export interface BpfEndpointValue {
  /** Unique identifier of the backend providing this endpoint */
  backendUid?: string;
  /** Service ID this endpoint belongs to */
  serviceId?: string;
  /** Locality priority bucket (0 = same node/zone, 6 = cross-network) */
  priority?: number;
  /** Backend index within this priority bucket */
  backendIndex?: number;
}

/** Response shape for GET /debug/config_dump/bpf/dual-engine */
export interface WorkloadBpfDump {
  workloadPolicies: BpfWorkloadPolicyValue[];
  backends: BpfBackendValue[];
  endpoints: BpfEndpointValue[];
  frontends: BpfFrontendValue[];
  services: BpfServiceValue[];
}

// ---------------------------------------------------------------------------
// /debug/config_dump/kernel-native  (ADS / kernel-native mode)
//
// The daemon serialises its internal xDS cache using protojson.Format() on
// Kmesh-specific proto types defined in api/v2/admin/config_dump.proto.
//
// Key fact: clusterConfigs / listenerConfigs / routeConfigs are arrays of
// RAW proto objects — there is NO envelope wrapper with versionInfo /
// lastUpdated.  Each element is directly a Cluster, Listener, or
// RouteConfiguration proto serialised to proto-JSON.
//
// Field names below are derived from the actual Go proto getters in:
//   api/v2/cluster/cluster.pb.go        → Cluster: name, connectTimeout, lbPolicy, apiStatus
//   api/v2/listener/listener.pb.go      → Listener: name, address, filterChains, apiStatus
//   api/v2/core/address.pb.go           → SocketAddress: ipv4 (uint32), port, protocol
//   api/v2/route/route.pb.go            → RouteConfiguration: name, virtualHosts, apiStatus
//   api/v2/route/route_components.pb.go → VirtualHost: name, domains, routes
// ---------------------------------------------------------------------------

/**
 * A single Cluster proto entry from GET /debug/config_dump/kernel-native.
 *
 * Serialised via protojson.Format() from api/v2/cluster/cluster.pb.go.
 *
 * Note: connectTimeout is a uint32 (seconds), NOT an Envoy duration string.
 */
export interface XdsCluster {
  /** Cluster name */
  name?: string;
  /** Connection timeout in seconds (uint32 proto field) */
  connectTimeout?: number;
  /** Load-balancing policy enum string (e.g. "ROUND_ROBIN") */
  lbPolicy?: string;
  /** Internal API reconciliation status */
  apiStatus?: string;
  /** Remaining proto fields — opaque catch-all */
  [key: string]: unknown;
}

/**
 * SocketAddress proto from api/v2/core/address.pb.go.
 *
 * Note: the IPv4 address is stored as a raw uint32 (network byte order),
 * NOT a dotted-decimal string.  Use a helper to render it as "a.b.c.d:port".
 */
export interface XdsSocketAddress {
  /** IPv4 address encoded as uint32 */
  ipv4?: number;
  /** Port number */
  port?: number;
  /** Protocol enum string ("TCP" / "UDP") */
  protocol?: string;
}

/**
 * A single Listener proto entry from GET /debug/config_dump/kernel-native.
 * Serialised via protojson.Format() from api/v2/listener/listener.pb.go.
 */
export interface XdsListener {
  /** Listener name */
  name?: string;
  /** Bound address (IPv4 uint32 + port) */
  address?: XdsSocketAddress;
  /** Filter chains (opaque proto objects) */
  filterChains?: Record<string, unknown>[];
  /** Internal API reconciliation status */
  apiStatus?: string;
  [key: string]: unknown;
}

/**
 * VirtualHost proto from api/v2/route/route_components.pb.go.
 */
export interface XdsVirtualHost {
  /** Virtual host name */
  name?: string;
  /** Domain patterns this virtual host responds to */
  domains?: string[];
  /** Route entries (opaque proto objects) */
  routes?: Record<string, unknown>[];
  [key: string]: unknown;
}

/**
 * A single RouteConfiguration proto entry from GET /debug/config_dump/kernel-native.
 * Serialised via protojson.Format() from api/v2/route/route.pb.go.
 */
export interface XdsRouteConfiguration {
  /** RouteConfiguration name */
  name?: string;
  /** List of virtual hosts */
  virtualHosts?: XdsVirtualHost[];
  /** Internal API reconciliation status */
  apiStatus?: string;
  [key: string]: unknown;
}

/**
 * Dynamic resources section of GET /debug/config_dump/kernel-native.
 * Each array holds raw proto objects — no envelope wrapping.
 */
export interface ConfigResources {
  /** Raw Cluster proto objects (api/v2/cluster/cluster.pb.go) */
  clusterConfigs?: XdsCluster[];
  /** Raw Listener proto objects (api/v2/listener/listener.pb.go) */
  listenerConfigs?: XdsListener[];
  /** Raw RouteConfiguration proto objects (api/v2/route/route.pb.go) */
  routeConfigs?: XdsRouteConfiguration[];
}

/** Response shape for GET /debug/config_dump/kernel-native */
export interface ConfigDump {
  dynamicResources?: ConfigResources;
}

// ---------------------------------------------------------------------------
// Generic daemon request state
// ---------------------------------------------------------------------------

export type DaemonRequestStatus = 'idle' | 'loading' | 'success' | 'error';

export interface DaemonRequestState<T> {
  /** Current lifecycle status of the request. */
  status: DaemonRequestStatus;
  /** Populated on success. */
  data: T | null;
  /** Populated on error. */
  error: string | null;
}
