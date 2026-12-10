# OpenCost

This plugin uses the [OpenCost](https://www.opencost.io/) project to add information about a cluster's cost to [Headlamp](https://headlamp.dev).
It will add a new column to tables listing Kubernetes resources, as well as charts, showing the cost of each resource over the selected time.

## Requirements

This plugins needs the following projects running in your cluster:

- OpenCost ([instructions](https://www.opencost.io/docs/installation/helm))
- Prometheus ([instructions](https://prometheus.io/docs/prometheus/latest/installation/))

## Configuration

Once the plugin is installed, go to the plugin's settings page and configure the service's URL
and any other desired customizations.

Headlamp releases with schema-driven settings generate this form from the JSON
schema in `package.json`:

| Setting             | Default  | Behavior                                                         |
| ------------------- | -------- | ---------------------------------------------------------------- |
| Enable in list view | `true`   | Adds the OpenCost column to supported resource lists.            |
| Namespace           | detected | Namespace containing the OpenCost service.                       |
| Service URL         | detected | Kubernetes service reference, optionally including a named port. |
| Default timespan    | `14d`    | Allocation window used for list and detail requests.             |
| Display currency    | `$`      | Symbol displayed before cost values.                             |

Administrators can supply defaults and cluster-specific values through Headlamp's
administrator settings. The plugin reads the effective value from the Headlamp Settings
API, so user values do not override an administrator-hidden or disabled setting. Headlamp
versions without schema-generated settings continue to use the legacy custom form and
`ConfigStore` values.

The namespace and service reference are validated both by the generated form and at
request time. Invalid or tampered values are not interpolated into Kubernetes proxy
paths; the plugin falls back to service discovery instead.
