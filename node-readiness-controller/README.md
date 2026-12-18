# Headlamp Node Readiness Controller Plugin

A read-only Headlamp plugin for inspecting [Node Readiness Controller](https://github.com/kubernetes-sigs/node-readiness-controller) resources, controller health, and per-node readiness evaluations in Kubernetes clusters.

> [!NOTE]
> The plugin provides a Kubernetes-native, read-only interface for observing `NodeReadinessRule` policies, dry-run simulations, `NodeReadinessEvaluation` node lifecycle records, and inline readiness status on core Kubernetes Nodes.

---

## Features

- **Sidebar Navigation**: **Node Readiness** parent entry with **Overview**, **Readiness Rules**, and **Node Evaluations** views.
- **Overview Dashboard & Controller Health**:
  - **Controller Health** status badge detecting active controller leader-election `Lease` renewals with automatic fallback to controller `Deployment` replica status.
  - Summary metric cards for **Total Rules**, **Taints Present**, **Evaluation Errors**, and **Pending Rule Sync**.
  - **Rules Requiring Attention** section surfacing rules with active taints, evaluation errors, or specs awaiting controller reconciliation.
- **Readiness Rules List & Inspection**:
  - Filterable rules table showing rule name (with **Dry Run** badge), **Enforcement** mode (`bootstrap-only` / `continuous` and `anyOf` policy indicator), **Status** (**OK**, **Pending**, **Dry Run**, **Failed**, **Terminating**), **Satisfied Nodes**, **Taints Present**, **Evaluation Errors**, **Selector**, **Taint** (`key=value:effect`), and resource age.
  - Rule details page displaying target **Node Selector**, **Enforcement Mode**, **Dry-run** flag, **Condition Policy** (`allOf` / `anyOf`), **Taint Managed**, **Last Evaluated At**, **Conditions to Evaluate** table (required status and fallback behavior), and **Dry-Run Simulation** impact summaries.
- **Node Evaluations & Condition Breakdown**:
  - Cluster-level list view displaying all `NodeReadinessEvaluation` custom resources with **State** (**Available**, **NotAvailable**, **Pending**), **Rules Status** (**OK**, **Not Ready**, **No Rules Applicable**, **Pending**), **Active Taints**, and optional **View Node** links when permitted by RBAC.
  - Evaluation details view showing readiness state, rules progress, active NRC taints, **Observation Conditions**, and expandable per-rule drawers with lifecycle timestamps (`firstEvaluatedAt`, `taintObservedAt`, `taintAddedAt`, `taintRemovedAt`), blocked/unblocked durations, `Visit rule` links, and condition-by-condition status breakdowns.
- **Native Node Details Lifecycle Extension**:
  - Injects a **Node Readiness Lifecycle** section directly into Headlamp's native Node details view above **Events** with active taints, evaluated rules, and a **View Full Evaluation** link.
  - Silently omitted when the `NodeReadinessEvaluation` CRD is not installed, access is forbidden, or the node has no evaluation resource.

---

## Architecture & Code Structure

```text
src/
|-- components/
|   |-- common/                         # Shared presentation & CRD fallback components
|   |   |-- CrdNotInstalled.tsx
|   |   |-- NodeSelectorDetails.tsx
|   |   |-- NodeSelectorSummary.tsx
|   |   |-- NodeStatusChips.tsx
|   |   |-- TaintChip.tsx
|   |   `-- index.ts
|   |-- evaluations/                    # NodeReadinessEvaluation list, details, and drawers
|   |   |-- EvaluationConditionsTable.tsx
|   |   |-- EvaluationDetails.test.tsx
|   |   |-- EvaluationDetails.tsx
|   |   |-- EvaluationList.test.tsx
|   |   |-- EvaluationList.tsx
|   |   |-- EvaluationRuleDrawer.tsx
|   |   |-- EvaluationRuleTable.test.tsx
|   |   |-- EvaluationRuleTable.tsx
|   |   `-- index.ts
|   |-- landing/                        # Overview dashboard cards & attention section
|   |   |-- AttentionRuleCard.tsx
|   |   |-- MetricCard.tsx
|   |   |-- MetricCardsGrid.test.tsx
|   |   |-- MetricCardsGrid.tsx
|   |   |-- RulesAttentionSection.test.tsx
|   |   |-- RulesAttentionSection.tsx
|   |   |-- StatusHeader.test.tsx
|   |   |-- StatusHeader.tsx
|   |   `-- index.ts
|   |-- node-extension/                 # Native Node details lifecycle section
|   |   |-- NodeReadinessExtension.test.tsx
|   |   |-- NodeReadinessExtension.tsx
|   |   `-- index.ts
|   `-- rules/                          # NodeReadinessRule list, details, and dry-run views
|       |-- DryRunResultsSection.tsx
|       |-- RuleConditionsTable.tsx
|       |-- RuleDetails.test.tsx
|       |-- RuleDetails.tsx
|       |-- RuleList.test.tsx
|       |-- RuleList.tsx
|       `-- index.ts
|-- resources/                          # CRD models and TypeScript types
|   |-- index.ts
|   |-- nodeReadinessEvaluation.test.ts
|   |-- nodeReadinessEvaluation.ts
|   |-- nodeReadinessRule.ts
|   `-- types.ts
|-- utils/                              # Pure helpers, routing, RBAC & controller health logic
|   |-- controllerHealth.test.ts
|   |-- controllerHealth.ts
|   |-- crdErrors.ts
|   |-- evaluationStats.test.ts
|   |-- evaluationStats.ts
|   |-- index.ts
|   |-- routes.ts
|   |-- ruleStats.test.ts
|   |-- ruleStats.ts
|   |-- useCanGetNodes.test.tsx
|   `-- useCanGetNodes.ts
|-- LandingPage.test.tsx                # Overview page tests
|-- LandingPage.tsx                     # Overview dashboard view
|-- headlamp-plugin.d.ts                # Ambient Headlamp module declarations
|-- index.test.tsx                      # Plugin registration tests
`-- index.tsx                           # Routes, sidebar entries, and Node section registration
```

---

## Prerequisites

- **Headlamp**: Version 0.41 or newer (required for custom-resource factories, detail views, and resource-table APIs).
- **Kubernetes Cluster & Controller**: A Kubernetes cluster (use a dedicated, disposable cluster such as Kind or Minikube for test fixtures).
  - For **Node Evaluations** and the native **Node Readiness Lifecycle** section, install the `NodeReadinessEvaluation` CRD and run the controller with `--enable-node-readiness-evaluation`.
- **CRDs Installed**:

  ```bash
  kubectl get crd nodereadinessrules.readiness.node.x-k8s.io nodereadinessevaluations.readiness.node.x-k8s.io
  ```

  To install the CRDs directly from upstream:

  ```bash
  kubectl apply -f https://raw.githubusercontent.com/kubernetes-sigs/node-readiness-controller/main/config/crd/bases/readiness.node.x-k8s.io_nodereadinessrules.yaml
  kubectl apply -f https://raw.githubusercontent.com/kubernetes-sigs/node-readiness-controller/main/config/crd/bases/readiness.node.x-k8s.io_nodereadinessevaluations.yaml
  ```

- **Permissions (RBAC)**: Views depend on the signed-in user's read permissions:

  | View                                             | Kubernetes Resources                                                                                                                                |
  | :----------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- |
  | **Overview** and **Readiness Rules**             | `get`, `list`, `watch` on `nodereadinessrules.readiness.node.x-k8s.io` (cluster-scoped)                                                             |
  | **Node Evaluations** and native **Node** details | `get`, `list`, `watch` on `nodereadinessevaluations.readiness.node.x-k8s.io` (cluster-scoped); optional `get` on core `nodes` for direct node links |
  | **Controller Health** badge on **Overview**      | Optional `get`, `list`, `watch` on `leases.coordination.k8s.io` and `deployments.apps` across namespaces                                            |

- **Node.js** (for building from source): Node 18+ and npm.

---

## Installation & Developer Quickstart

### Option 1: Install from Headlamp Plugin Catalog

In Headlamp Desktop, open **Plugin Catalog**, search for **Node Readiness Controller** (`@headlamp-k8s/node-readiness-controller`), select **Install**, and reload Headlamp.

> [!NOTE]
> Check the published release version in the catalog: `0.1.0-alpha` includes the Overview, Readiness Rules, and Dry-Run views. To use newer views added after `0.1.0-alpha` (such as Node Evaluations and the native Node details section), build from `main` below.

### Option 2: Build or Develop from Source

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/headlamp-k8s/plugins.git
   cd plugins/node-readiness-controller
   npm install
   ```

2. Run in live development mode with Headlamp:

   ```bash
   npm start
   ```

   Or build and package the plugin archive, then extract it into your local Headlamp plugins directory and reload Headlamp:

   ```bash
   npm run build
   npm run package
   ```

   See Headlamp's [Building & Installing Plugins guide](https://headlamp.dev/docs/latest/development/plugins/building/) for your OS plugins directory path.

### Automated Tests & Code Quality

```bash
# Run Vitest unit tests
npm test

# TypeScript type check
npx tsc --noEmit

# ESLint check
npm run lint

# Format check with Prettier
npx prettier --check src test-files README.md
```

---

## Testing with Sample Fixtures

The [`test-files/`](./test-files/) directory contains sample `NodeReadinessRule` and `NodeReadinessEvaluation` manifests covering healthy, tainted, dry-run, evaluation-error, pending-sync, and blocked/available node states.

> [!WARNING]
>
> **Use an explicitly selected disposable cluster (e.g., Kind or Minikube).**
>
> - Verify your active context (`kubectl config current-context`) before applying fixtures so you do not modify a shared or production cluster.
> - Fixtures are scoped to opt-in test labels (`test.readiness.k8s.io/*`) to protect standard worker nodes.
> - For UI snapshot verification, pause controller reconciliation before applying fixtures. If testing live enforcement, only label dedicated sandbox nodes.
> - `04-evaluation-error-rule.yaml` uses a `NoExecute` taint, which triggers immediate pod evictions if matched against live nodes.

### Status Subresource Seeding (Snapshot Testing)

Because the `NodeReadinessRule` and `NodeReadinessEvaluation` CRDs use the `/status` subresource, `kubectl apply` only creates or updates `.spec` and ignores embedded `.status` fields.

> [!IMPORTANT]
> If the controller is running, its reconciliation loop overwrites seeded `.status` fields with live cluster evaluations. Scale down or pause the controller first when reproducing static fixture states.

```bash
# 1. Verify active context is a disposable cluster
kubectl config current-context

# 2. Pause controller reconciliation (skip if only CRDs are installed)
kubectl scale deployment -n nrr-system nrr-controller-manager --replicas=0

# 3. Apply resource specifications
kubectl apply -f test-files/

# 4. Seed /status for fixtures with predefined status (05-pending-rule.yaml intentionally stays unreconciled)
for file in test-files/0[1-4]*.yaml test-files/0[6-8]*.yaml test-files/1[01]*.yaml; do
  kubectl replace --subresource=status -f "$file"
done
```

See [`test-files/README.md`](./test-files/README.md#2-apply-fixtures-and-seed-status-subresources) for PowerShell instructions, individual fixture details, and live enforcement workflows.

```bash
# Cleanup fixtures
kubectl delete -f test-files/
```

---

## Contributing & License

This project is licensed under the Apache License 2.0. Contributions and feedback are welcome! Please refer to Headlamp's [plugin development guide](https://headlamp.dev/docs/latest/development/plugins/) and [AGENTS.md](./AGENTS.md).
