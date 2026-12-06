# Node Readiness Controller plugin UX and scale

**Live end-to-end UX validated at 100 workers; Evaluations UI measured through 1,500 workers with seeded data (`Chrome/158.0.8127.37`, Headlamp `0.45.0`), plus the 100-rule-per-node CRD upper bound.** Live cluster reconciliation completed cleanly through **100 KWOK workers** (`100/100` worker NREs, `103` total NREs); at **500 workers** on a single-node Kind control plane, concurrent controller writes to shared `NodeReadinessRule.status` arrays hit `409 Conflict` / `etcdserver: request timed out` at `485/500`, so the controller was paused and Tiers 2–4 (`500`, `1,000`, `1,500` KWOK workers) were completed by statically seeding `NodeReadinessEvaluation.status` objects to isolate and measure Headlamp UI scaling.

## Offline results

Plugin branch `feature/scale-testing-and-limits` (plugins repository base `b74f61ef`, including PR #1541; live cluster runs tested against `node-readiness-controller` commit `b747e1b`), Windows 11 x64, Intel Core Ultra 5 125U, approximately 15.5 GiB RAM, Node `v24.18.0`, plugin SDK `0.14.0`. Run the following from the plugin directory:

```sh
node test-files/scale/evaluation-list.cjs
```

Each synthetic list has one evaluation per node, one condition per rule, and exactly one unsatisfied rule on every tenth node. The script serializes compact UTF-8 JSON, parses a fresh copy, then calls the same `getEvaluationSummary` function used by the evaluations table. It checks the blocked-node and satisfied-rule totals on every pass. Times are medians of seven runs after one warm-up. Bytes are deterministic for this fixture. Timings depend on the host and concurrent load.

| Evaluations | Rules per node | List bytes | Parse (ms) | Summarize all rows (ms) |
| ----------: | -------------: | ---------: | ---------: | ----------------------: |
|         100 |              1 |     59,286 |       0.15 |                    0.02 |
|         100 |             20 |    818,486 |       2.28 |                    0.05 |
|         500 |              1 |    296,926 |       0.70 |                    0.03 |
|         500 |             20 |  4,092,926 |       9.43 |                    0.25 |
|       1,000 |              1 |    593,976 |       1.60 |                    0.10 |
|       1,000 |             20 |  8,185,976 |      19.74 |                    0.50 |
|       1,500 |              1 |    892,026 |       2.16 |                    0.09 |
|       1,500 |             20 | 12,280,026 |      26.47 |                    0.67 |

At the largest tier, increasing rule density from one to 20 multiplied the list size by 13.8. Parsing dominated summary calculation in this workload (`26.47 ms` vs `0.67 ms` for 1,500 × 20). Longer messages, more conditions, and API metadata change these sizes. Retained browser heap also includes parsed objects, the Headlamp cache, and table state.

### UX checks

All **174 tests across 16 files** (`Vitest` + `React Testing Library`), `tsc --noEmit`, `eslint`, and `prettier` pass on this branch. Run `npm test` (or `npx vitest run -c node_modules/@kinvolk/headlamp-plugin/config/vite.config.mjs` on Node 24 Windows) from the plugin directory.

| Operator task                   | What the component tests exercise                                                                                                                                                                                                                              |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Find a rule requiring attention | Render 20 rules with 1,500 node records each; change the final node in one rule (`Taints Present` updates `0 -> 1`). Caps rendered attention cards at `MAX_VISIBLE_ATTENTION_CARDS` (`24`) and guards `LandingPage` hook stability across loading transitions. |
| Investigate a changing node     | Expand rule 20, mutate it from satisfied to unsatisfied, and move it first (stays expanded, updates `1/1 -> 0/1`). Paginate (`25/page`) and filter by rule name at the `100`-rule CRD upper bound (`EvaluationRuleTable`).                                     |
| Interpret summary and details   | Blocked-to-recovered lifecycle transitions update state, taints, and condition breakdowns; `ActiveTaintChips` caps visible taints (`5` in details/extension, `2` in list cells) with `+N more` overflow tooltips.                                              |
| Open a native Node page         | Extension loads cleanly, renders available/blocked nodes, paginates rules (`[10, 25, 50]`), caps taint chips, and omits itself on `403` / `404`.                                                                                                               |

## Live browser validation

### Reported run results

Measured in headless Chrome (`Chrome/158.0.8127.37`, `1440x900`, HTTP cache disabled) against live Headlamp `0.45.0` connected to a 3-node Kind cluster (`kind-nrc-dev`: `1` control-plane + `2` real worker nodes) plus KWOK workers and 20 continuous rules (`ux-scale-1`..`20`). Total `NodeReadinessEvaluation` objects in each tier equal `KWOK workers + 3`.

- **Harness & raw JSON results:** Generated using [test-files/scale/browser-scale-bench.mjs](../test-files/scale/browser-scale-bench.mjs), [test-files/scale/scale-harness.mjs](../test-files/scale/scale-harness.mjs), and [test-files/scale/operator-workflow-trace.mjs](../test-files/scale/operator-workflow-trace.mjs) (with shared context/ownership helpers in [test-files/scale/scale-common.mjs](../test-files/scale/scale-common.mjs)). Checked-in raw JSON outputs live in:
  - [tier-100.json](../test-files/scale/results/tier-100.json), [tier-500.json](../test-files/scale/results/tier-500.json), [tier-1000.json](../test-files/scale/results/tier-1000.json), [tier-1500.json](../test-files/scale/results/tier-1500.json) (initial 4-tier sweep browser measurements)
  - [tier-100-checks.json](../test-files/scale/results/tier-100-checks.json) (`check-tier` + `check-rules` output for the live `100`-worker run)
  - [tier-1500-verified.json](../test-files/scale/results/tier-1500-verified.json) (strict `1,500`-worker repeat browser measurements) and [tier-1500-checks.json](../test-files/scale/results/tier-1500-checks.json) (`check-tier` + paused `check-rules` output from that same `1,500`-worker cluster)
  - [operator-workflow-trace-100.json](../test-files/scale/results/operator-workflow-trace-100.json) (live `100`-worker start-to-finish operator workflow trace)
- **Tier 1 (`100` workers, live controller):** Running NRC commit `b747e1b` (`feat/nre-stamp-enforcement-mode`) with `--enable-node-readiness-evaluation --kube-api-qps=100 --kube-api-burst=200 --node-concurrent-reconciles=10 --rule-concurrent-reconciles=1`. Strict verification in [tier-100-checks.json](../test-files/scale/results/tier-100-checks.json) confirmed `workers: 100`, `totalNREs: 103`, `complete: 100` (each worker holding all `20` unique `ux-scale-1..20` entries), and `check-rules` confirmed `100` `nodeEvaluations` per rule across all `20` rules (`2,000` total records; `1,041,311 B` decoded rule LIST; `2,494,476 B` decoded eval LIST). Includes a 100-node fleet burst (`17.06 nodes/s` patch rate, `0` errors; idle WS `0.1 frames/s` / `2,608 B/s` vs active burst `1.3 frames/s` / `31,779 B/s`; `0` long tasks `>50 ms`; max rAF gap `183 ms`; `notAvailVisibleOnPage1: 0`).
- **Tiers 2–4 (`500`, `1,000`, `1,500` workers, seeded NREs):** In the initial 4-tier sweep (`tier-{500,1000,1500}.json`), the live controller wrote `485/500` complete NREs before concurrent writes to shared `NodeReadinessRule.status` arrays hit `409 Conflict` and `etcdserver: request timed out`, after which controller writes were paused and remaining `NodeReadinessEvaluation.status` objects were statically seeded. Overview and Rules at Tiers 2–4 therefore loaded the **retained `NodeReadinessRule.status` footprint left when the controller paused** (`5,004,778 B` / `4.77 MiB` decoded across all 3 seeded tiers), while Evaluations List loaded the full scaled `NodeReadinessEvaluation` collection (`11.98 -> 23.52 -> 35.06 MiB` decoded).
  - **Strict repeat verification (`tier-1500-verified.json` & `tier-1500-checks.json`):** A subsequent run with the strict `check-tier` / `check-rules` tooling paused the live controller during Tier-2 scale-up (`minNodeEvaluations: 163`, `maxNodeEvaluations: 166`, `3,288` total `nodeEvaluations` across `20` rules, `0` `failedNodes` in [tier-1500-checks.json](../test-files/scale/results/tier-1500-checks.json)), seeded `1,341` remaining NREs, and verified **`1,500/1,500` KWOK workers** (`1,503` total NREs) each held all `20` exact unique rule entries. Browser metrics in [tier-1500-verified.json](../test-files/scale/results/tier-1500-verified.json) on that verified cluster measured `ruleListDecodedBytes: 1,673,673 B` (`Overview 4,802 ms` / `Rules 4,366 ms`), `evalDecodedBytes: 36,414,454 B` (`34.73 MiB`), Eval cold `7,821 ms` median / `8,432 ms` worst, search `829 ms`, next page `443 ms`, and mounted DOM `15` rows / `700` nodes. _(Future runs of `browser-scale-bench.mjs` also embed `checkTier` and `checkRules` directly inside the output JSON.)_

|                                     Workers (`Total NREs`) |     Overview / Rules cold (med) _(rule LIST decoded)_ | Eval list cold med / worst |            Eval decoded LIST | Search / Next page / Sort (med) | Heap baseline -> list -> post-nav |     Eval Details / Rule 20 expand | Native Node load | Patch command to visible row update |
| ---------------------------------------------------------: | ----------------------------------------------------: | -------------------------: | ---------------------------: | ------------------------------: | --------------------------------: | --------------------------------: | ---------------: | ----------------------------------: |
|                                `100` (`103`) _(live ctrl)_ |      `1,270` / `1,513 ms` _(`1,041,311 B`, live 103)_ |       `1,521` / `1,628 ms` |   `2,494,476 B` (`2.38 MiB`) |            `499` / `100 ms` / — |      `53.6 -> 108.6 -> 189.2 MiB` | `1,240 ms` / `217 ms` (`873` DOM) |       `2,123 ms` |                          `1,410 ms` |
|     `500` (`503`) _(seeded NREs; ~500-worker rule status)_ | `2,640` / `3,091 ms` _(`5,004,778 B`, ~500 retained)_ |       `2,739` / `4,600 ms` | `12,565,544 B` (`11.98 MiB`) |        `525` / `115` / `102 ms` |      `53.5 -> 116.1 -> 204.1 MiB` | `1,595 ms` / `260 ms` (`879` DOM) |       `2,078 ms` |                          `1,427 ms` |
| `1,000` (`1,003`) _(seeded NREs; ~500-worker rule status)_ | `4,844` / `4,611 ms` _(`5,004,778 B`, ~500 retained)_ |       `7,071` / `7,613 ms` | `24,665,133 B` (`23.52 MiB`) |        `765` / `301` / `299 ms` |       `53.9 -> 73.4 -> 219.1 MiB` | `3,382 ms` / `594 ms` (`879` DOM) |       `5,241 ms` |                          `2,013 ms` |
| `1,500` (`1,503`) _(seeded NREs; ~500-worker rule status)_ | `6,078` / `6,223 ms` _(`5,004,778 B`, ~500 retained)_ |       `9,267` / `9,349 ms` | `36,764,633 B` (`35.06 MiB`) |        `825` / `514` / `333 ms` |        `53.8 -> 82.2 -> 82.3 MiB` | `3,587 ms` / `552 ms` (`879` DOM) |       `6,525 ms` |                          `2,272 ms` |

**Mounted DOM stability across all fleet tiers:** Evaluations List kept **15 mounted body rows** and **700 total DOM nodes** at `100`, `500`, `1,000`, and `1,500` workers. Evaluation Details kept **873–879 DOM nodes** with the active-taints overflow badge (`+15 more`) verified on every tier.

### Live 100-worker operator workflow trace

Captured end-to-end against the live 100-worker cluster (`complete: 100`, `totalNREs: 103`, `2,000` `nodeEvaluations` across `20` rules) using [test-files/scale/operator-workflow-trace.mjs](../test-files/scale/operator-workflow-trace.mjs) (`kwok-node-0`, expanded rule `ux-scale-1`; raw JSON in [operator-workflow-trace-100.json](../test-files/scale/results/operator-workflow-trace-100.json)):

- **Before (`2026-12-01T06:51:57.362Z` UI / `06:51:58.272Z` K8s API):** Opened `/c/kind-nrc-dev/nrc/evaluations/kwok-node-0` and expanded `#rule-eval-ux-scale-1-header` (`5,941 ms`). UI showed `NotAvailable`, `Total: 20 | Satisfied: 0 | Unsatisfied: 20`, `5` active taint chips + `+15 more`, rule row `Enforcement continuous | Status Unsatisfied | Taint readiness.k8s.io/scale-rule-1:NoSchedule | Conditions 0/1`, and drawer `Blocked at Last Evaluation 1m 54s | ConditionsNotSatisfied | network.k8s.io/CalicoReady Unsatisfied (False vs True)`. Matching K8s API (`resourceVersion: 12060800`): `CalicoReady=False`, `21` node taints (`20` NRC + `1` KWOK), `nreState: NotAvailable`.
- **Condition flip (`2026-12-01T06:51:58.288Z`):** Issued `scale-harness.mjs flip-one kwok-node-0 True` (`CalicoReady=True`) with the detail page and `ux-scale-1` drawer left open (no manual reload).
- **After (`2026-12-01T06:52:13.447Z` UI / `06:52:14.512Z` K8s API — `15,117 ms` end-to-end):** The open page and expanded drawer transitioned in place to `Available`, `Total: 20 | Satisfied: 20 | Unsatisfied: 0`, rule row `Status Satisfied | Taint — | Conditions 1/1`, and drawer `Unblock Duration 2h 45m | NodeReady | All conditions satisfied and taint "readiness.k8s.io/scale-rule-1" is absent. | network.k8s.io/CalicoReady Satisfied (True vs True) | Taint Removed At: 0s`. Matching K8s API (`resourceVersion: 12064566`): `CalicoReady=True`, `1` node taint remaining (`kwok.x-k8s.io/node`), `nreState: Available`, `ruleStatus: Satisfied`, `taintStatus: Absent`, `reason: NodeReady`, `taintRemovedAt: 2026-12-01T06:52:13Z`.

### Timer definitions (how `browser-scale-bench.mjs` measures each column)

| Metric                                               | Timer start                                                                                                                                                                                                                                                                                                           | Timer stop                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview / Rules / Eval list cold**                | `performance.now()` immediately before `page.goto(...)` (`waitUntil: 'load'`) in a fresh incognito browser context with `Network.setCacheDisabled({ cacheDisabled: true })`                                                                                                                                           | When `waitForFunction` observes rendered target text/rows (`Total Rules` + `Explore All Rules (20)`, `>=10` rows + `ux-scale-`, or `tbody tr > 0` with pagination total `>= TIER`). Median and worst across `3` contexts.                                                                                                                                                                                                                                                                                                                     |
| **Rule / Eval decoded LIST**                         | Browser `PerformanceResourceTiming` API                                                                                                                                                                                                                                                                               | `Math.max(decodedBodySize)` across non-watch `nodereadinessrules` / `nodereadinessevaluations` requests.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Search**                                           | Immediately before clicking and typing `kwok-node-{TIER-1}` into `#table-search-field` (`delay: 5 ms`)                                                                                                                                                                                                                | When `tbody tr.length === 1` containing `kwok-node-{TIER-1}` (`3` runs).                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Next page**                                        | Immediately before clicking next-page pagination (`button[aria-label="Go to next page"]` / `button[title="Go to next page"]`)                                                                                                                                                                                         | When first `tbody tr` text changes (`3` runs).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Sort**                                             | Immediately before clicking the `Name` header `.MuiTableSortLabel-root` / `button[aria-label*="Sort"]` button                                                                                                                                                                                                         | **Archived measurements** (`tier-100.json`–`tier-1500.json`, `tier-1500-verified.json`): stopped when first `tbody tr` text changed (`3` runs; at `100`, the old sort selector matched `null` in `tier-100.json`). **Current `browser-scale-bench.mjs` (future runs):** resets away from `descending` if needed, then waits until the `Name` header `aria-sort` matches the target direction (`ascending`/`descending`) and at least `2` visible row names are ordered accordingly (`localeCompare`, `numeric: true`, `sensitivity: 'base'`). |
| **Heap baseline -> list -> post-nav**                | CDP `Performance.getMetrics JSHeapUsedSize` after `HeapProfiler.collectGarbage` + `300 ms` on neutral `/c/<cluster>/namespaces` (`networkidle2`)                                                                                                                                                                      | Re-measured after Evaluations list settles (`+1.5 s`), and again after `3` detail/list round-trips.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Eval Details / Rule 20 expand / Native Node load** | Immediately before `page.goto(.../nrc/evaluations/kwok-node-0)` (or clicking `#rule-eval-ux-scale-20-header`, or `page.goto(.../nodes/kwok-node-0)`)                                                                                                                                                                  | When `ux-scale-20` + `Rule Evaluations` / `Readiness Conditions Breakdown` / `Node Readiness Lifecycle` + `Readiness Rules (20)` appear in the DOM.                                                                                                                                                                                                                                                                                                                                                                                           |
| **Patch command to visible row update**              | `tFlip0 = performance.now()` **immediately before spawning the `kubectl patch` subprocess** via `scale-harness.mjs` (`flip-one` patching `Node.status` condition `CalicoReady=True` in Tier 1 live mode; `seed-nre-state` patching `NodeReadinessEvaluation.status` directly to `Available` in Tiers 2–4 seeded mode) | When Puppeteer `waitForFunction` detects `kwok-node-0` row text in the DOM transition from `NotAvailable` to `Available`. Because this spans subprocess spawn, API write, controller reconciliation (Tier 1), Watch/WS delivery, `useThrottle(..., 1000)`, and DOM update, it cannot isolate WebSocket latency or browser paint timing (`singleNodeWatchToPaintMs` in the archived raw JSONs; `singleNodePatchToRowUpdateMs` in `browser-scale-bench.mjs`).                                                                                   |

### CRD schema upper bound (`100` rules on a single node)

Tested on `kwok-node-0` with **100 rules** and **100 active taints** (the CRD schema `maxItems: 100` bound) inside the 1,500-worker cluster using [test-files/scale/crd-upper-bound.mjs](../test-files/scale/crd-upper-bound.mjs):

- **Evaluation Details (`/nrc/evaluations/kwok-node-0`):** `3,767 ms` load, **`25` mounted accordions** (`1–25 of 100` paginated), **`941` total DOM nodes**, `+95 more` overflow chip rendered. Filtering to `crd-bound-rule-99` took `1,734 ms`. The harness then verified that its condition breakdown opened.
- **Native Node Page (`/nodes/kwok-node-0`):** `3,154 ms` load, **`1,140` total DOM nodes**, paginated `SimpleTable` (`18` table rows mounted across sections), `+95 more` overflow chip rendered.

### Reproduction setup (matching the measured topology and controller flags)

Use Bash, `kubectl`, Node.js, [Mike Farah yq](https://github.com/mikefarah/yq), and the benchmark-only Puppeteer install below (tested with `puppeteer@25.18.1` and headless `Chrome/158.0.8127.37`; `package.json` intentionally omits Puppeteer so regular plugin installs do not download headless Chrome):

```bash
# Run from the plugin root (node-readiness-controller/):
npm install
npm install --no-save puppeteer@25.18.1
# If Chrome for Testing is not already cached, install it or point to your Chrome binary:
# npx puppeteer browsers install chrome
# export PUPPETEER_EXECUTABLE_PATH=/path/to/chrome
```

Begin in a checkout of `node-readiness-controller` pinned at commit **`b747e1b`** (`feat/nre-stamp-enforcement-mode` with `--enable-node-readiness-evaluation`). Both setups use NRC's [workload scripts and manifests](https://github.com/kubernetes-sigs/node-readiness-controller/tree/main/hack/test-workloads).

> [!NOTE] > `hack/test-workloads/kwok.yaml` deploys `registry.k8s.io/kwok/kwok:v0.7.0` with `securityContext.runAsNonRoot: true`, `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, and `--config=/root/.kwok/kwok.yaml` (without a numeric `runAsUser`). Under Kubernetes **Restricted** Pod Security Standards, `runAsNonRoot: true` **and** a non-zero `runAsUser` are required; however, adding `runAsUser: 65532` alone fails at startup with `stat /root/.kwok/kwok.yaml: permission denied` unless you also relocate the mounted `--config` path out of `/root/.kwok` (for example to `/etc/kwok/kwok.yaml`). Setting `runAsNonRoot: false` violates Restricted PSS and should only be used as a temporary test workaround in non-Restricted local Kind namespaces (such as default `kube-system`) if you keep the `/root/.kwok` mount unchanged.

**Kind topology matching the measured 3 real-node + KWOK cluster (`Total NREs = workers + 3`):**

```bash
set -euo pipefail
kind create cluster --name nrc-ux --config=- <<'EOF'
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
  - role: worker
  - role: worker
EOF
test "$(kubectl config current-context)" = kind-nrc-ux
kubectl apply --server-side -f hack/test-workloads/kwok.yaml
kubectl wait --for=condition=Established crd/stages.kwok.x-k8s.io --timeout=120s
kubectl apply -f hack/test-workloads/stage-fast.yaml
kubectl -n kube-system rollout status deploy/kwok-controller --timeout=180s
make install

# Option A — run controller locally with the exact measured scale flags:
go run ./cmd/main.go \
  --enable-node-readiness-evaluation \
  --kube-api-qps=100 \
  --kube-api-burst=200 \
  --node-concurrent-reconciles=10 \
  --rule-concurrent-reconciles=1

# Option B — or deploy in-cluster and patch container args with the same flags:
# make docker-build IMG_PREFIX=nrc-ux-controller IMG_TAG=local
# kind load docker-image nrc-ux-controller:local --name nrc-ux
# make deploy IMG_PREFIX=nrc-ux-controller IMG_TAG=local
# kubectl -n nrr-system patch deploy/nrr-controller-manager --type='json' \
#   -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kube-api-qps=100"},{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kube-api-burst=200"},{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--node-concurrent-reconciles=10"},{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--rule-concurrent-reconciles=1"},{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--enable-node-readiness-evaluation"}]'
```

### Populate, verify, and run each tier

All scale scripts require `CLUSTER_CONTEXT` to be exported explicitly so mutating and cleanup commands never target an unintended kubeconfig context. Carry `export CLUSTER_CONTEXT=kind-nrc-ux` into every shell used during reproduction:

```bash
export CLUSTER_CONTEXT=kind-nrc-ux
export HEADLAMP_URL=http://localhost:4467
kubectl config use-context "$CLUSTER_CONTEXT"
```

1. Apply the 20 continuous scale rules **once** (scoped via `nodeSelector.matchLabels: { type: kwok, suite: nrc-ux-scale }` so unrelated `type=kwok` workers never acquire benchmark taints; NRC CRD CEL validation requires taint keys prefixed with `readiness.k8s.io/`):

   ```bash
   node test-files/scale/scale-harness.mjs apply-rules
   ```

2. Create the benchmark-owned KWOK workers (`ensure-workers` injects `suite: nrc-ux-scale` into each Node before applying and records Kubernetes UIDs per context so cleanup verifies current node ownership) and set the blocked `CalicoReady=False` baseline with `set-condition False` (which patches only `suite=nrc-ux-scale` benchmark workers). Verify **exact** 20 unique rule entries (`ux-scale-1`..`20`), `state === "NotAvailable"`, all rule statuses `Unsatisfied` + `Present`, and (when checking the live baseline) the Node's observed `network.k8s.io/CalicoReady=False` condition:

   ```bash
   node test-files/scale/scale-harness.mjs ensure-workers 100 /path/to/nrc/hack/test-workloads/kwok-template.yaml
   node test-files/scale/scale-harness.mjs set-condition False

   # Use --live after live controller convergence (Tier 1); omit --live for seeded NRE tiers:
   node test-files/scale/scale-harness.mjs check-tier 100 NotAvailable --live
   ```

   Or run the equivalent standalone verification inline (which requires `rules.length === 20`, exact unique `ux-scale-1..20` names, Node `CalicoReady=False` in live mode, and prints `totalNREs`):

   ```bash
   tier=100
   kubectl --context "$CLUSTER_CONTEXT" get nodes -l suite=nrc-ux-scale -o json > workers.json
   kubectl --context "$CLUSTER_CONTEXT" get nodereadinessevaluations -o json > evaluations.json
   node - "$tier" --live <<'JS'
   const fs = require('node:fs');
   const readItems = file => JSON.parse(fs.readFileSync(file, 'utf8')).items;
   const tier = Number(process.argv[2]);
   const checkNodeCondition = process.argv.includes('--live');
   const workers = readItems('workers.json');
   const evaluations = readItems('evaluations.json');
   const evalMap = new Map(evaluations.map(e => [e.metadata.name, e]));
   const expected = Array.from({ length: 20 }, (_, i) => `ux-scale-${i + 1}`);
   const expectedSet = new Set(expected);
   const incomplete = workers.filter(node => {
     const name = node.metadata.name;
     if (checkNodeCondition) {
       const cond = (node.status?.conditions ?? []).find(c => c.type === 'network.k8s.io/CalicoReady');
       if (!cond || cond.status !== 'False') return true;
     }
     const ev = evalMap.get(name);
     if (!ev || ev.status?.state !== 'NotAvailable') return true;
     const rules = ev.status?.rules ?? [];
     if (rules.length !== expected.length) return true;
     const matched = new Set();
     for (const r of rules) {
       if (!expectedSet.has(r.ruleName) || r.ruleStatus !== 'Unsatisfied' || r.taintStatus !== 'Present') {
         return true;
       }
       matched.add(r.ruleName);
     }
     return matched.size !== expected.length;
   });
   console.log({
     workers: workers.length,
     totalNREs: evaluations.length,
     complete: workers.length - incomplete.length,
     firstIncomplete: incomplete[0]?.metadata.name ?? null,
   });
   if (workers.length !== tier || incomplete.length > 0) process.exitCode = 1;
   JS
   ```

3. Run the browser benchmark against Headlamp (`HEADLAMP_URL` and `CLUSTER_CONTEXT` exported above; `browser-scale-bench.mjs` exits non-zero in live mode if either forward or reverse fleet convergence fails):

   ```bash
   # Tier 1 (live controller):
   OUT_JSON=test-files/scale/results/tier-100.json \
     node test-files/scale/browser-scale-bench.mjs 100

   # Tier 1 live operator workflow trace (Evaluation Details + expanded rule drawer -> flip -> API match):
   OUT_JSON=test-files/scale/results/operator-workflow-trace-100.json \
     node test-files/scale/operator-workflow-trace.mjs kwok-node-0 ux-scale-1

   # Tiers 2–4 (stop/pause live controller after etcd contention, record rule status counts, seed remaining NRE statuses, then benchmark UI):
   node test-files/scale/scale-harness.mjs check-rules
   node test-files/scale/scale-harness.mjs seed-nres 1500 /path/to/nrc/hack/test-workloads/kwok-template.yaml
   node test-files/scale/scale-harness.mjs check-tier 1500 NotAvailable
   OUT_JSON=test-files/scale/results/tier-1500-verified.json \
     node test-files/scale/browser-scale-bench.mjs 1500 --seeded

   # CRD 100-rule-per-node upper bound check:
   node test-files/scale/crd-upper-bound.mjs kwok-node-0
   ```

4. For teardown, confirm `CLUSTER_CONTEXT` is set and run `node test-files/scale/scale-harness.mjs cleanup` (every `kubectl` command passes `--context "$CLUSTER_CONTEXT"`, and `cleanup` deletes only `suite=nrc-ux-scale` rules, `suite=nrc-ux-scale` / harness-recorded worker nodes, and `suite=nrc-ux-scale` or tracked-worker evaluations—preserving unrelated `type=kwok` nodes and their `kwok-node-*` evaluations), then delete any disposable cluster (`kind delete cluster --name nrc-ux`). See [Mentorship issue #327](https://github.com/kubernetes-sigs/node-readiness-controller/issues/327).

## Implemented UI Limits & Optimizations

- **Overview & Rule List (`LandingPage.tsx`, `RulesAttentionSection.tsx`, `RuleList.tsx`):**
  - `useThrottle(..., 1000)` batches watch updates on both `LandingPage` and `RuleList`.
  - `LandingPage` computes `getRuleStats(rule)` once per rule inside `useMemo`.
  - `RulesAttentionSection` caps rendered attention cards at `MAX_VISIBLE_ATTENTION_CARDS` (`24`) with a summary hint to inspect full lists in All Rules.
  - Legacy `status.nodeEvaluations` arrays inside `NodeReadinessRule` remain the primary payload driver for rule list size (`5,004,778 B` / `4.77 MiB` decoded at ~500 node records across 20 rules).
- **Evaluation List (`EvaluationList.tsx`):**
  - `useThrottle(evaluations, 1000)` limits watch re-render frequency during fleet bursts.
  - Per-object `WeakMap` caching avoids recomputing `getEvaluationSummary` and `getActiveTaints` across sort/filter `getValue` and `render` passes.
  - `ResourceListView` table pagination keeps mounted DOM rows constant (`15` rows / `700` DOM nodes from `100` to `1,500` workers). Two distinct client-side bottlenecks appear separately in the observations: initial full JSON `LIST` size (`36.76 MB` / `35.06 MiB` decoded at `1,500 × 20`) corresponds to the `9,267 ms` median cold load, while post-load table filtering on `#table-search-field` measured `825 ms` median at `1,500 × 20` _(no Chrome CPU profile was recorded to isolate JS filtering vs React table re-render cost within those `825 ms`)_.
  - Active taint chips in table cells are capped at `2` + `+N more` tooltip via shared `ActiveTaintChips`.
- **Single-Node Inspection (`EvaluationDetails.tsx`, `EvaluationRuleTable.tsx`, `NodeReadinessExtension.tsx`):**
  - `ActiveTaintChips` caps rendered active taint chips at `5` + `+N more` tooltip on both Evaluation Details and the native Node extension.
  - `EvaluationRuleTable` lazy-mounts drawer contents (`unmountOnExit: true`) and automatically enables name filtering + `25`-per-page pagination when a node has `> 25` evaluated rules (tested through the `100`-rule CRD schema bound).
  - `NodeReadinessExtension` configures `rowsPerPage={[10, 25, 50]}` on its `SimpleTable`.
