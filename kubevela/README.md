# KubeVela for Headlamp

> **Status: alpha.** This plugin is in early development.

View [KubeVela](https://kubevela.io) Applications in Headlamp.

- **Application list:** phase, number of components, how many are healthy, and
  the workflow status of each Application.
- **Application details:** the components with their type, cluster, health and
  traits; the workflow steps with their phase and duration (including step
  groups and `forEach` steps); the resources the Application applied, linked to
  their Headlamp pages; and the Application's conditions.
- A message instead of an empty list when KubeVela is not installed in the
  cluster.

The plugin reads `applications.core.oam.dev` with the connected user's
Kubernetes permissions.

## Known limitations

- Only Applications are shown. Definitions, ApplicationRevisions and
  standalone WorkflowRuns are not.
- Applied resources are linked only when they are on the local cluster and of
  a kind Headlamp has a page for. Others are listed by name.
- Tested with KubeVela 1.11 on a single cluster.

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
