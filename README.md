# Headlamp Plugins

This is a repository of official plugins that Headlamp uses or recommends.

[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/10702/badge)](https://www.bestpractices.dev/projects/10702)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/headlamp-k8s/plugins/badge)](https://scorecard.dev/viewer/?uri=github.com/headlamp-k8s/plugins)


## Current Plugins

| Plugin | Description | Notes | Maintainers |
| ---------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [agent-sandbox](./agent-sandbox) | Inspect Agent Sandbox resources and their relationships. | Read-only alpha. | |
| [ai-assistant](./ai-assistant) | Integrates AI capabilities directly into Headlamp. | | [@ashu8912](https://github.com/ashu8912) |
| [app-catalog](./app-catalog) | Provides a new area where users can install Helm charts and manage releases. | Desktop only. Shipped with Headlamp desktop builds by default. | [@ashu8912](https://github.com/ashu8912) |
| [backstage](./backstage) | Provides links to the resource's views in Backstage. | See also the [Headlamp integration for Backstage](https://github.com/headlamp-k8s/backstage-plugin). | [@yolossn](https://github.com/yolossn) |
| [cert-manager](./cert-manager) | A UI for viewing and managing cert-manager. | | [@yolossn](https://github.com/yolossn) |
| [cluster-api](./cluster-api) | See your Cluster API management clusters in Headlamp's sidebar and map. | Learn more about CAPI with the [Cluster API book](https://cluster-api.sigs.k8s.io/). | [@mboersma](https://github.com/mboersma) [@ChayanDass](https://github.com/ChayanDass) |
| [flux](./flux) | Visualize Flux in Headlamp. | |[@ashu8912](https://github.com/ashu8912) |
| [hubble](./hubble) | See the network traffic Cilium Hubble records between pods. | Alpha. | [@9p-tech](https://github.com/9p-tech) |
| [karpenter](./karpenter) | Adds Karpenter-specific custom resources to the Headlamp UI. | | [@SinghaAnirban005](https://github.com/SinghaAnirban005) |
| [keda](./keda) | A UI for viewing and managing KEDA resources. | | [@adwait-godbole](https://github.com/adwait-godbole), [@yolossn](https://github.com/yolossn) |
| [kueue](./kueue) | A UI for viewing Kueue Cohorts, ClusterQueues, LocalQueues, ResourceFlavors, and Workloads. | 0.1.0-alpha. | |
| [knative](./knative) | A UI for viewing and managing Knative. | | [@kahirokunn](https://github.com/kahirokunn), [@mudit06mah](https://github.com/mudit06mah) |
| [kompose](./kompose) | Translates docker-compose manifests to Kubernetes's. | Runs kompose in a job in the cluster for now. | [@joaquimrocha](https://github.com/joaquimrocha) |
| [kro](./kro) | A UI for viewing kro (Kube Resource Orchestrator) ResourceGraphDefinitions and their instances. | Alpha. | [@danbruno101](https://github.com/danbruno101) |
| [kubevela](./kubevela) | View KubeVela Applications, their revisions and definitions: components, workflow steps, applied resources, what changed between revisions and where each definition is used. | Alpha. | [@NachiketPatil26](https://github.com/NachiketPatil26) |
| [kyverno](./kyverno) | A UI for viewing and managing Kyverno policies and reports. | | [@joaquimrocha](https://github.com/joaquimrocha), [@itvi-1234](https://github.com/itvi-1234) |
| [minikube](./minikube) | A UI for minikube, for running Kubernetes locally. | | [@illume](https://github.com/illume) |
| [node-readiness-controller](./node-readiness-controller) | A UI for Node Readiness Controller resources. | 0.1.0-alpha. Tracks [kubernetes-sigs/node-readiness-controller#327](https://github.com/kubernetes-sigs/node-readiness-controller/issues/327). | [@vishnukothakapu](https://github.com/vishnukothakapu), [@AnuragThePathak](https://github.com/AnuragThePathak), [@ajaysundark](https://github.com/ajaysundark) |
| [opencost](./opencost) | See the costs of your workloads in Headlamp. | | [@yolossn](https://github.com/yolossn) |
| [plugin-catalog](./plugin-catalog) | Install Headlamp plugins with one click. | Shipped with Headlamp desktop builds by default. |[@yolossn](https://github.com/yolossn) |
| [prometheus](./prometheus) | Provides a Prometheus-powered chart in the details views of workloads. | Needs Prometheus installed in the cluster for the chart to be shown. Shipped with Headlamp desktop and CI builds by default. | [@yolossn](https://github.com/yolossn) |
| [radius](./radius) | Visualize and manage Radius applications. |  | [@filipevrevez](https://github.com/filipevrevez) |
| [strimzi](./strimzi) | The Strimzi plugin for Headlamp, based on the [original](https://github.com/cesaroangelo/strimzi-headlamp) strimzi-headlamp project. | [Demo](https://www.youtube.com/watch?v=MNt28s6b5d8) | [@cesaroangelo](https://github.com/cesaroangelo), [@krrish-sehgal](https://github.com/krrish-sehgal) |
| [velero](./velero) | Shows Velero backup schedule coverage on workload/namespace detail views, plus cluster-wide Schedules, Backups, and Restores. | Read-only Phase 1 + Phase 2. Tracks [kubernetes-sigs/headlamp#5198](https://github.com/kubernetes-sigs/headlamp/issues/5198) and [plugins#939](https://github.com/headlamp-k8s/plugins/issues/939). | [@Pragati5-DEBUG](https://github.com/Pragati5-DEBUG) |
| [volcano](./volcano) | Visualize and manage Volcano jobs. |  | [@mahmoudmagdy1-1](https://github.com/mahmoudmagdy1-1) |

## External plugins

These are some of the plugins maintained outside of the plugins repo by others.

Please see [headlamp plugins on Artifact Hub](https://artifacthub.io/packages/search?kind=21&sort=relevance&page=1) for a list of plugins published there.

| Plugin | Description | Notes | Maintainers |
| ---------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [inspektor-gadget](https://github.com/inspektor-gadget/headlamp-plugin/) | This is a Headlamp plugin exposing and show-casing IG gadgets. |  | [@ashu8912](https://github.com/ashu8912) |
| [Trivy](https://github.com/kubebeam/trivy-headlamp-plugin) | Trivy compliance and vulnerabilities in Headlamp. |   | [@mgalesloot](https://github.com/mgalesloot) |
| [Kubescape](https://github.com/kubescape/headlamp-plugin) | The Kubescape Headlamp plugin provides views in Headlamp for configuration and vulnerabilities scanning, based on information delivered by the Kubescape operator. |  | [@mgalesloot](https://github.com/mgalesloot) |
| [KubeVirt](https://github.com/buttahtoast/headlamp-plugins/tree/main/kubevirt) | A plugin for managing KubeVirt virtual machines within a Kubernetes cluster. |   | [@buttahtoast](https://github.com/buttahtoast) |
| [Gatekeeper](https://github.com/sozercan/gatekeeper-headlamp-plugin) | A Headlamp plugin for managing [Gatekeeper](https://open-policy-agent.github.io/gatekeeper/) policies, violations, and a library of community-sourced policies. | | [@sozercan](https://github.com/sozercan) |
| [KAITO](https://github.com/kaito-project/headlamp-kaito) | Enhances the KAITO AKS extension with a visual interface in Headlamp for model deployment and GPU provisioning. | |[@chloe608](https://github.com/chloe608), [@chewong](https://github.com/chewong)|
| [KubeVirt](https://github.com/naval-group/headlamp-kubevirt) | A comprehensive plugin for managing KubeVirt virtual machines: full VM lifecycle, VNC/serial console, VM Doctor (diagnostics, forensics, disk inspector), templates, image catalog, metrics, and more. | [ArtifactHub](https://artifacthub.io/packages/headlamp/headlamp-kubevirt/headlamp_kubevirt) | [@naval-group](https://github.com/naval-group) |
| [Strimzi](https://github.com/cesaroangelo/strimzi-headlamp) | The Headlamp plugin for managing Strimzi (Apache Kafka on Kubernetes) resources. | [Demo](https://www.youtube.com/watch?v=MNt28s6b5d8) | [@cesaroangelo](https://github.com/cesaroangelo) |
| [Fortem IDP](https://github.com/cybrixcc/headlamp-fortem) | View and manage Fortem environments, clusters, and cost metrics directly in Headlamp. Fortem is a self-hosted AI-native Kubernetes Internal Developer Platform. | [ArtifactHub](https://artifacthub.io/packages/headlamp/fortem/fortem) | [@dspv](https://github.com/dspv) |
| [MetalLB](https://github.com/YotamKorah/headlamp-metallb-plugin) | View and manage MetalLB resources in Headlamp. MetalLB is a load-balancer implementation for bare metal Kubernetes clusters, using standard routing protocols. | [ArtifactHub](https://artifacthub.io/packages/headlamp/headlamp-metallb-plugin/headlamp-metallb-plugin) | [@YotamKorah](https://github.com/YotamKorah) | 
| [Istio](https://github.com/eottabom/istio-headlamp-plugin) | Istio service mesh UI with first-class ambient mode support. Shows Istio resource specs in detail pages, namespace enrollment, waypoints, ztunnel/CNI health, and L4/L7 policy checks. | [ArtifactHub](https://artifacthub.io/packages/headlamp/istio-headlamp-plugin/istio-headlamp-plugin) | [@eottabom](https://github.com/eottabom) |



## Installation / Usage

You can install official plugins directly from Headlamp's **Plugin Catalog** (shipped with Headlamp desktop builds), using the `pluginctl` CLI, or by placing plugin packages in Headlamp's plugins directory.

For detailed instructions, see the [Headlamp Plugin Installation documentation](https://headlamp.dev/docs/latest/installation/desktop/plugins-install-desktop/).

## Development

See the [architecture overview](docs/architecture.md) for the repository
structure and shared plugin tooling.

For examples of plugins created for learning and documentation purposes, please refer to the [examples folder](https://github.com/headlamp-k8s/headlamp/tree/main/plugins#plugins) in Headlamp's repository.

## Contributing & Reporting Bugs

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) for development setup, testing, and commit guidelines.

- **Bugs & feature requests:** [GitHub Issues](https://github.com/headlamp-k8s/plugins/issues)
- **Security vulnerabilities:** Please see [SECURITY.md](./SECURITY.md)

## Releases

See [Preparing signed plugin releases](docs/releases.md) for the Actions-based
build, signature and provenance attachments, Artifact Hub metadata handoff,
and download verification.

## License

The plugins in this repository are released under the terms of the [MIT license](./LICENSE).
