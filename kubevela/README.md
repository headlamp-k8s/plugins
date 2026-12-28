# KubeVela for Headlamp

> **Status: alpha.** This plugin is in early development.

View [KubeVela](https://kubevela.io) Applications in Headlamp.

- **Application list:** phase, number of components, how many are healthy, and
  the workflow status of each Application.
- **Application details:** the components with their type, cluster, health and
  traits; the workflow steps with their phase and duration (including step
  groups and `forEach` steps); the resources the Application applied, linked to
  their Headlamp pages; and the Application's conditions.
- **Revisions:** each Application's ApplicationRevisions, newest first, with
  whether they succeeded, their workflow status and publish version. A
  revision's page shows its components, the definitions it recorded, and what
  changed since the revision before it: components and traits added, removed or
  changed, and policy and workflow changes. Revisions stored with gzip or zstd
  compression are decoded in the browser.
- **Definitions:** the component, trait, policy and workflow step definitions
  in the cluster, each on its own tab, with their description, workload,
  the workloads a trait applies to, or a workflow step's category.
- **Definition details:** the kind-specific fields, the CUE template, and the
  Applications that use the definition. An Application in a namespace with its
  own copy of a definition is matched to that copy, as KubeVela does.
- A message instead of an empty list when KubeVela is not installed in the
  cluster.

The plugin reads Applications, ApplicationRevisions and definitions in
`core.oam.dev` with the connected user's Kubernetes permissions.

## Known limitations

- Standalone WorkflowRuns are not shown yet.
- KubeVela keeps only the most recent revisions of each Application
  (`--application-revision-limit`), so older ones are not listed.
- "Used by" only counts types named in an Application's spec, not the default
  workflow steps KubeVela adds when an Application has no workflow.
- Applied resources are linked only when they are on the local cluster and of
  a kind Headlamp has a page for. Others are listed by name.
- Tested with KubeVela 1.11 and 1.12 on a single cluster.

## Try it

`test-files/demo-apps.yaml` creates three Applications: a healthy one, one
with a suspended workflow, and one with a broken image.

```sh
kubectl apply -f test-files/demo-apps.yaml
```

## Local development

From this directory, with Node.js 22:

```sh
npm ci
npm run build
npm run tsc
npm run lint
npm run format -- --check
npm test
```

Use `npm run start` to load the plugin in a development Headlamp instance. See
the [Headlamp plugin development guide](https://headlamp.dev/docs/latest/development/plugins/).
