# Prometheus

## Plugin settings

Metrics enablement, discovery, service address/subpath, display ranges, and
Tinkerbell scrape-job settings are stored per cluster. The cluster-keyed
schema describes those existing values for administrator validation. The
existing cluster selector and connection-test UI is retained because generated
forms do not support this dynamic nested interface.

On Headlamp hosts with the experimental/preview schema Settings API, all
charts and controls consume the same effective administrator, cluster, and user
value. Hidden clusters are omitted and disabled clusters are read-only.
Malformed or administrator-managed values without a usable default fail closed
instead of reviving stale user state. Older hosts retain ConfigStore behavior.

Showing or hiding metrics does not copy inherited defaults into your settings.
On first use, the plugin tries auto-detection unless a service address or
an administrator policy says otherwise. You can correct a non-text Tinkerbell
scrape job in the plugin settings.

If a cluster has unsupported fields, select it in the plugin settings, choose
**Remove unsupported fields**, then **Save**. This keeps supported settings
such as the service address and leaves other clusters unchanged.

These settings only select Prometheus endpoints and presentation. They do not
grant backend privilege or bypass Kubernetes RBAC.

This plugin adds advanced charts to the details view of workload resources.

It also shows optional Argo CD Application charts for sync activity, average sync duration, and
orphaned resources. These charts appear only when Prometheus is enabled for the selected cluster
and the resource is `argoproj.io/v1alpha1` `Application`. Missing Argo CD metrics simply show the
normal no-data state.

On PersistentVolumeClaim details, use the disk chart's **Timespan** and **Resolution**
selectors to override the cluster's defaults for the current view. These choices do not
change plugin settings and reset when switching clusters. **Pause** and **Resume**
control automatic refresh independently of the selected range and resolution.
Changing either selector starts a fresh chart session, so late responses from
the previous selection cannot replace the currently selected range's data.

## Enabling Charts

For the charts to be shown, Prometheus must be installed in the cluster.

### Installing Prometheus from Headlamp

You can install Prometheus from Headlamp (desktop version only) by selecting the Apps
page from the sidebar, searching for "prometheus" and installing the app/chart from the "prometheus-community" repository.

### Metrics stored outside the cluster

The plugin sends its queries through the Kubernetes API server's service proxy, so it needs a
Service in the cluster that answers the
[Prometheus HTTP query API](https://prometheus.io/docs/prometheus/latest/querying/api/)
(`/api/v1/query` and `/api/v1/query_range`).

Collectors that only scrape and forward metrics with `remote_write`, such as Grafana Alloy or the
OpenTelemetry Collector, do not serve that API. With only such a collector in the cluster,
auto-detection finds nothing and the charts show "Couldn't detect Prometheus in your cluster."

To use the charts in that setup, run something in the cluster that can answer queries for the
stored metrics, for example a Prometheus, Thanos Query or Mimir query frontend Service. Then, in
the plugin settings for that cluster:

1. Turn off **Auto detect**.
2. Set **Prometheus Service Address** to that Service as `namespace/service-name:port`, for
   example `monitoring/thanos-query:9090`.
3. If the API is served under a path prefix (Mimir uses `/prometheus`), set **Prometheus Service
   Subpath** as well.
4. Use **Test Connection** to check that the plugin can reach it.

## Knative

For the charts of Knative Services, Revisions and Eventing resources, and the metrics they need,
see the
[Knative plugin documentation](../knative/README.md#prometheus-metrics-integration).

## Tinkerbell Controller Health

For Tinkerbell controller metrics configuration and chart details, see the
[Tinkerbell plugin documentation](../tinkerbell/README.md#controller-health-metrics).
