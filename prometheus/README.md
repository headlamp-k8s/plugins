# Prometheus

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

## Knative

For the charts of Knative Services, Revisions and Eventing resources, and the metrics they need,
see the
[Knative plugin documentation](../knative/README.md#prometheus-metrics-integration).

## Tinkerbell Controller Health

For Tinkerbell controller metrics configuration and chart details, see the
[Tinkerbell plugin documentation](../tinkerbell/README.md#controller-health-metrics).

## Namespace-scoped queries

For prom-label-proxy configured with `-label namespace -query-param namespace`,
disable **Auto detect**, set **Prometheus Service Address** to the proxy service,
and enable **Send resource namespace**. Charts then send the viewed resource's
namespace in the `namespace` query parameter. Cluster-scoped resources have no
namespace to send and may be rejected by the proxy.

For **Test Connection**, enter a namespace you can access in
**Namespace for connection test**. This value is used only for that test.
