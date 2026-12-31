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

// The v1alpha1 fields used by the read-only views. A selector describes
// candidates, while a containerRecord is evidence of an actual selection.
export interface Selector {
  namespaces?: string[];
  pods?: Record<string, string[]>;
  labelSelectors?: Record<string, string>;
  expressionSelectors?: { key: string; operator: string; values?: string[] }[];
  annotationSelectors?: Record<string, string>;
  fieldSelectors?: Record<string, string>;
  nodeSelectors?: Record<string, string>;
  nodes?: string[];
  podPhaseSelectors?: string[];
}

interface PodTarget {
  selector?: Selector;
  mode?: string;
  value?: string;
  containerNames?: string[];
}

export interface Target extends PodTarget {
  selector: Selector;
  label: string;
  summary: string;
  remoteCluster?: string;
}

interface ChaosSpec extends PodTarget {
  action?: string;
  duration?: string;
  remoteCluster?: string;
  timeOffset?: string;
  stressors?: { cpu?: unknown; memory?: unknown };
  // NetworkChaos has a peer selector. HTTPChaos has a string target.
  target?: PodTarget | string;
  [field: string]: unknown;
}

// API resource names and embedded spec keys have different casing, e.g.
// httpchaos, HTTPChaos and httpChaos. Keep the mapping beside the schema.
export const kinds = {
  podchaos: 'PodChaos',
  networkchaos: 'NetworkChaos',
  iochaos: 'IOChaos',
  stresschaos: 'StressChaos',
  timechaos: 'TimeChaos',
  dnschaos: 'DNSChaos',
  httpchaos: 'HTTPChaos',
  schedules: 'Schedule',
  workflows: 'Workflow',
} as const;
export type ResourceName = keyof typeof kinds;
export const resourceNames = Object.keys(kinds) as ResourceName[];
type FaultKind = Exclude<(typeof kinds)[ResourceName], 'Schedule' | 'Workflow'>;
const templateKeys = {
  PodChaos: 'podChaos',
  NetworkChaos: 'networkChaos',
  IOChaos: 'ioChaos',
  StressChaos: 'stressChaos',
  TimeChaos: 'timeChaos',
  DNSChaos: 'dnsChaos',
  HTTPChaos: 'httpChaos',
} as const satisfies Record<FaultKind, string>;
type EmbeddedChaos = Partial<Record<(typeof templateKeys)[FaultKind], ChaosSpec>>;
type ScheduleSpec = EmbeddedChaos & { type?: string; schedule?: string };
interface WorkflowSpec {
  entry?: string;
  templates?: (EmbeddedChaos & {
    name: string;
    templateType: string;
    deadline?: string;
    children?: string[];
    conditionalBranches?: { target: string; expression?: string }[];
    schedule?: ScheduleSpec;
  })[];
}

interface ContainerRecord {
  id: string;
  phase: string;
  selectorKey?: string;
  injectedCount?: number;
  recoveredCount?: number;
  events?: { operation: string; type: string; timestamp: string; message?: string }[];
}

export interface ExperimentRecord extends ContainerRecord {
  namespace?: string;
  pod?: string;
}

export interface Experiment {
  apiVersion?: string;
  kind: string;
  metadata: {
    name: string;
    namespace: string;
    uid?: string;
    creationTimestamp?: string;
    annotations?: Record<string, string>;
  };
  spec: ChaosSpec & ScheduleSpec & WorkflowSpec & { workflow?: WorkflowSpec };
  status?: {
    conditions?: { type: string; status: string; reason?: string }[];
    experiment?: { desiredPhase?: string; containerRecords?: ContainerRecord[] };
    active?: { name?: string; namespace?: string; kind?: string }[];
    time?: string;
    entryNode?: string;
    startTime?: string;
    endTime?: string;
  };
}

function summarize(selector: Selector, namespace: string): string {
  if (selector.pods && Object.keys(selector.pods).length) {
    return (
      Object.entries(selector.pods)
        .flatMap(([ns, pods]) => pods.map(pod => `${ns}/${pod}`))
        .join(', ') || '—'
    );
  }
  const scope = selector.namespaces?.length ? selector.namespaces.join(', ') : namespace;
  const pairs = (map: Record<string, string> = {}, prefix = '') =>
    Object.entries(map).map(([k, v]) => `${prefix}${k}=${v}`);
  const parts = [
    ...pairs(selector.labelSelectors),
    ...(selector.expressionSelectors ?? []).map(
      ({ key, operator, values }) =>
        `${key} ${operator}${values?.length ? ` (${values.join(', ')})` : ''}`
    ),
    ...pairs(selector.annotationSelectors, 'annotation '),
    ...pairs(selector.fieldSelectors, 'field '),
    ...pairs(selector.nodeSelectors, 'node label '),
  ];
  if (selector.nodes?.length) parts.push(`nodes: ${selector.nodes.join(', ')}`);
  if (selector.podPhaseSelectors?.length)
    parts.push(`phase: ${selector.podPhaseSelectors.join(', ')}`);
  return `${scope}: ${parts.join(', ') || 'All pods'}`;
}

function readRecord(record: ContainerRecord, remoteCluster?: string): ExperimentRecord {
  // Pod and container IDs are namespace/name and namespace/name/container.
  const parts = record.id?.split('/') ?? [];
  if (
    remoteCluster ||
    parts.length < 2 ||
    parts.length > 3 ||
    !parts.every(part => /^[a-z0-9][a-z0-9.-]*$/.test(part))
  )
    return record;
  return { ...record, namespace: parts[0], pod: parts[1] };
}

export type ExperimentPhase = ReturnType<typeof observedPhase>;

function observedPhase({ kind, metadata, status }: Experiment) {
  const isTrue = (type: string) =>
    status?.conditions?.some(c => c.type === type && c.status === 'True');
  if (isTrue('Paused') || metadata.annotations?.['experiment.chaos-mesh.org/pause'] === 'true')
    return 'Paused';
  if (kind === 'Schedule') return status?.active?.length ? 'Active' : 'Scheduled';
  if (kind === 'Workflow') {
    const finished = isTrue('Accomplished') || !!status?.endTime;
    // A workflow whose entry node was aborted also receives Accomplished.
    if (metadata.annotations?.['workflow.chaos-mesh.org/abort'] === 'true') {
      return finished ? 'Aborted' : 'Aborting';
    }
    if (finished) return 'Accomplished';
    if (status?.conditions?.some(c => c.type === 'Scheduled' && c.status === 'False')) {
      return 'Pending';
    }
    if (status?.startTime) return 'Running';
    if (isTrue('Scheduled')) return 'Scheduled';
  }
  const records = status?.experiment?.containerRecords ?? [];
  if (records.some(({ events }) => events?.[events.length - 1]?.type === 'Failed')) return 'Failed';
  // The controller completes the current operation even if desiredPhase
  // changes mid-flight. Its intermediate phases describe the previous state.
  if (records.some(r => r.phase.startsWith('Injected/'))) return 'Recovering';
  if (records.some(r => r.phase.startsWith('Not Injected/'))) return 'Injecting';
  // Chaos Mesh also sets AllRecovered when every selected record is still
  // "Not Injected" before the first successful Apply.
  const untouched = records.length > 0 && records.every(r => r.injectedCount === 0);
  if (isTrue('AllRecovered') && !untouched) return 'Recovered';
  if (status?.experiment?.desiredPhase === 'Stop' && records.some(r => r.phase === 'Injected')) {
    return 'Recovering';
  }
  if (isTrue('AllInjected') || (records.length && records.every(r => r.phase === 'Injected')))
    return 'Injected';
  if (isTrue('Selected')) return 'Selected';
  return 'Unknown';
}

function actionFor(chaos?: ChaosSpec) {
  if (!chaos) return;
  if (chaos.action) return chaos.action;
  if (chaos.timeOffset) return `Offset ${chaos.timeOffset}`;
  if (chaos.stressors) {
    const resources = [chaos.stressors.cpu && 'CPU', chaos.stressors.memory && 'Memory'];
    return `${resources.filter(Boolean).join(' + ')} stress`.trim();
  }
  if (chaos.stressngStressors) return 'stress-ng';
  if (typeof chaos.target === 'string') {
    const operations = ['abort', 'delay', 'replace', 'patch'].filter(key => chaos[key]);
    return [chaos.target, operations.join(', ')].join(' ').trim();
  }
}

function embeddedSpec(parent: EmbeddedChaos, kind?: string) {
  if (!kind || !Object.prototype.hasOwnProperty.call(templateKeys, kind)) return;
  return parent[templateKeys[kind as FaultKind]];
}

export function describeExperiment(experiment: Experiment) {
  const { kind, metadata, spec, status } = experiment;
  const targets: Target[] = [];

  function addTargets(chaos: ChaosSpec | undefined, targetKind: string, name?: string) {
    if (!chaos) return;
    function add(source: PodTarget, label: string) {
      const { selector, mode, value } = source;
      if (!selector) return;
      const containerNames =
        targetKind === 'PodChaos' && chaos.action !== 'container-kill'
          ? undefined
          : source.containerNames;
      const containers = containerNames?.length
        ? ` · containers: ${containerNames.join(', ')}`
        : '';
      const summary = summarize(selector, metadata.namespace) + containers;
      targets.push({
        label,
        selector,
        mode,
        value,
        containerNames,
        remoteCluster: chaos.remoteCluster,
        summary,
      });
    }
    add(chaos, name ?? 'Selector');
    if (chaos.target && typeof chaos.target === 'object') {
      add(chaos.target, name ? `${name} · Peer` : 'Peer');
    }
  }

  const workflow = kind === 'Workflow' ? spec : spec.workflow;
  const chaos = kind === 'Schedule' ? embeddedSpec(spec, spec.type) : spec;
  let duration = chaos?.duration;
  let deadline: string | undefined;
  if (workflow) {
    const templates = new Map(workflow.templates?.map(t => [t.name, t]));
    deadline = templates.get(workflow.entry)?.deadline;
    if (kind === 'Workflow' && status?.startTime && status.endTime) {
      const elapsed = Date.parse(status.endTime) - Date.parse(status.startTime);
      if (elapsed >= 0) duration = `${elapsed / 1000}s`;
    }
    // Only reachable templates can select pods. Set iteration visits newly
    // added names once, even with shared children or a malformed cycle.
    const names = new Set([workflow.entry]);
    for (const name of names) {
      const template = templates.get(name);
      if (!template) continue;
      template.children?.forEach(child => names.add(child));
      template.conditionalBranches?.forEach(branch => names.add(branch.target));
      const step = template.schedule ?? template;
      const stepKind = template.schedule?.type ?? template.templateType;
      addTargets(embeddedSpec(step, stepKind), stepKind, template.name);
    }
  } else {
    addTargets(chaos, kind === 'Schedule' ? spec.type : kind);
  }
  const first = targets[0];
  const scope = first?.remoteCluster ? `${first.remoteCluster} / ` : '';
  const extra = targets.length > 1 ? ` (+${targets.length - 1})` : '';
  return {
    workflow,
    phase: observedPhase(experiment),
    action: actionFor(chaos) ?? workflow?.entry ?? spec.type ?? '—',
    duration: duration ?? '—',
    deadline,
    targets,
    targetSummary: first ? `${scope}${first.summary}${extra}` : '—',
    records: (status?.experiment?.containerRecords ?? []).map(record =>
      readRecord(record, spec.remoteCluster)
    ),
  } as const;
}
