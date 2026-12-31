# Chaos Mesh for Headlamp

Open **Chaos Mesh → Experiments** to see which faults [Chaos Mesh](https://chaos-mesh.org/)
has applied to your workloads. The plugin uses your Kubernetes permissions and is read-only.

The sidebar entry appears when the cluster serves at least one supported resource in
`chaos-mesh.org/v1alpha1`. The plugin discovers each kind independently, so a partial
installation works too.

- Filter by namespace, kind, or phase across `PodChaos`, `NetworkChaos`, `IOChaos`,
  `StressChaos`, `TimeChaos`, `DNSChaos`, `HTTPChaos`, `Schedule`, and `Workflow`.
- Open an experiment to inspect selectors, duration, target records, injection and recovery
  counts, operation messages, and Kubernetes events. Follow a target link to its pod.
- Open a schedule to see its cron expression and active experiments. A completed workflow
  shows the elapsed time separately from the entry template's deadline. Follow **Entry node**
  to inspect the run in Headlamp's custom resource viewer.

## Find experiments from a workload

Open a Pod, Deployment, StatefulSet, or Namespace and look under **Chaos Mesh experiments**.
An experiment can target a different namespace from the one where it was created.

| Match | Meaning |
| --- | --- |
| Target record | The controller recorded a pod in scope. Check the operation history to see whether injection succeeded. |
| Selector match | The selector includes the namespace, pod, or pod template. Selection modes such as `one` can limit which candidates receive a fault. |

The plugin checks pod ownership using controller UIDs, following ReplicaSets for Deployments.
When a pod name is reused, the plugin ignores records whose operations all predate the
current pod. Without timestamps it cannot distinguish identically named pods. When a
selector in scope requires node labels, the plugin checks the cluster's nodes. If that read
fails, recorded targets and matches by node name remain available. Remote targets stay
visible in experiment details without linking to local pods.

## Kubernetes access

The plugin reads API discovery at `/apis/chaos-mesh.org/v1alpha1`. It does not need access to
CustomResourceDefinitions. Grant the following permissions for the views you use.

| Resource | Verbs | Used for |
| --- | --- | --- |
| Supported `chaos-mesh.org` resources | `get`, `list`, `watch` | Experiment lists, details, and workload links |
| Core `events` | `list`, `watch` | Events for the experiment UID in its namespace |
| Core `pods` and `apps/replicasets` | `list`, `watch` | Pod ownership in the workload namespace |
| Core `nodes` | `list`, `watch` | Only for selectors that use node labels |

Workload pages look across namespaces for experiments. If access to a kind is denied,
the plugin warns about incomplete results and keeps accessible experiments visible.

Opening an entry node uses Headlamp's own permissions to read the WorkflowNode and its
resource definition. The plugin does not watch WorkflowNodes or traverse child nodes.

## Local development

From this directory with Node.js 22, run the repository checks.

```sh
npm ci
npm run build
npm run tsc
npm run lint
npm run format -- --check
npm test
```

Use `npm run start` with a [Headlamp development instance](https://headlamp.dev/docs/latest/development/plugins/).
To check the plugin without injecting a fault, use an existing experiment with target records.

1. Filter **Chaos Mesh → Experiments** by its namespace. Open the experiment and compare
   its phase and records with `kubectl get <resource> <name> -n <namespace> -o yaml`.
2. Follow a target pod link, then open the experiment from the pod's **Target record** row.
3. Check the pod's namespace and owning Deployment or StatefulSet for the same link.
4. Switch to a cluster without Chaos Mesh. The sidebar entry and workload section should disappear.

## Screenshots

These screenshots show Headlamp connected to a local kind cluster running Chaos Mesh 2.8.8.
Three experiments ran against disposable workloads in the `mesh-demo` namespace.

![Experiment list with phase, action, target, and duration](screenshots/experiments.png)

During the checkout outage, Chaos Mesh recorded one successful injection.

![PodChaos while the checkout pod was unavailable](screenshots/injected.png)

After recovery, the same record shows both operations and the related Kubernetes events.

![PodChaos injection and recovery history](screenshots/detail.png)

The pod page distinguishes the recorded outage from a schedule that could select the same pod.

![Pod details showing recorded targets and selector matches](screenshots/pod.png)

The worker workflow ran a warm-up step followed by a short CPU stress test.

![Completed workflow with templates, deadlines, and events](screenshots/workflow.png)
