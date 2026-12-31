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

import { describeExperiment, type Experiment, type Selector, type Target } from './experiments';

export const workloadKinds = ['Pod', 'Deployment', 'StatefulSet', 'Namespace'];

interface PodMetadata {
  uid?: string;
  creationTimestamp?: string;
  ownerReferences?: { controller?: boolean; uid: string }[];
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
}

// Labels can overlap between controllers. Only follow managing owner references
// when attributing a named pod or a past injection to a controller.
export function ownedPods(
  controller: Workload,
  pods: Workload[],
  replicaSets: Pick<Workload, 'metadata'>[]
) {
  const { namespace, uid } = controller.metadata;
  if (!uid || !namespace) return [];
  const managedBy = (metadata: PodMetadata) =>
    metadata.ownerReferences?.find(ref => ref.controller)?.uid;
  const owners = new Set<string>();
  if (controller.kind === 'StatefulSet') owners.add(uid);
  if (controller.kind === 'Deployment') {
    for (const { metadata } of replicaSets) {
      if (metadata.namespace === namespace && metadata.uid && managedBy(metadata) === uid) {
        owners.add(metadata.uid);
      }
    }
  }
  return pods.filter(
    ({ metadata }) => metadata.namespace === namespace && owners.has(managedBy(metadata))
  );
}

interface PodSpec {
  containers?: { name: string }[];
  nodeName?: string;
  restartPolicy?: string;
  schedulerName?: string;
  serviceAccountName?: string;
}

export interface Workload {
  kind: string;
  metadata: PodMetadata & { name: string; namespace?: string };
  spec?: PodSpec & { template?: { metadata?: PodMetadata; spec?: PodSpec } };
  status?: {
    phase?: string;
    podIP?: string;
    podIPs?: { ip: string }[];
    nominatedNodeName?: string;
  };
}

type NodeLabels = ReadonlyMap<string, Record<string, string>>;

function matchesMap(actual?: Record<string, string>, required?: Record<string, string>) {
  return Object.entries(required ?? {}).every(([key, value]) => actual?.[key] === value);
}

function matchesPhase(phase?: string, phases?: string[]) {
  // Chaos Mesh skips terminated pods only when the selector omits phase requirements.
  if (!phases?.length) return phase !== 'Succeeded' && phase !== 'Failed';
  if (!phase || phases.includes(`!${phase}`)) return false;
  return phases.includes(phase) || phases.every(p => p.startsWith('!'));
}

function matchesNode({ nodes, nodeSelectors }: Selector, name?: string, labels?: NodeLabels) {
  // Chaos Mesh combines the nodes named explicitly with those selected by label.
  const byLabel = Object.keys(nodeSelectors ?? {}).length > 0;
  if (!nodes?.length && !byLabel) return true;
  if (!name) return false;
  return nodes?.includes(name) || (byLabel && matchesMap(labels?.get(name), nodeSelectors));
}

export function matchesNamespace(selector: Selector, namespace: string, fallback: string) {
  const field = selector.fieldSelectors?.['metadata.namespace'];
  if (field !== undefined && field !== namespace) return false;
  return selector.namespaces?.length
    ? selector.namespaces.includes(namespace)
    : namespace === fallback;
}

function matchesPod(
  { selector, containerNames }: Target,
  workload: Workload,
  nodeLabels?: NodeLabels,
  namedPods?: string[]
) {
  const isPod = workload.kind === 'Pod';
  const spec = isPod ? workload.spec : workload.spec?.template?.spec;
  // Container selection is applied even to pods selected by name.
  if (containerNames?.length && !spec?.containers?.some(c => containerNames.includes(c.name))) {
    return false;
  }
  if (namedPods) return isPod && namedPods.includes(workload.metadata.name);
  const metadata = isPod ? workload.metadata : workload.spec?.template?.metadata;
  const status = isPod ? workload.status : undefined;
  const labels = metadata?.labels ?? {};
  if (!matchesNode(selector, spec?.nodeName, nodeLabels)) return false;
  if (!matchesPhase(status?.phase, selector.podPhaseSelectors)) return false;
  const fields = {
    'metadata.name': isPod ? workload.metadata.name : undefined,
    'metadata.namespace': workload.metadata.namespace,
    'spec.nodeName': spec?.nodeName,
    'spec.restartPolicy': spec?.restartPolicy,
    'spec.schedulerName': spec?.schedulerName,
    'spec.serviceAccountName': spec?.serviceAccountName,
    'status.phase': status?.phase,
    'status.podIP': status?.podIPs?.[0]?.ip ?? status?.podIP,
    'status.nominatedNodeName': status?.nominatedNodeName,
  };
  if (!matchesMap(fields, selector.fieldSelectors)) return false;
  if (!matchesMap(labels, selector.labelSelectors)) return false;
  if (!matchesMap(metadata?.annotations, selector.annotationSelectors)) return false;

  return (selector.expressionSelectors ?? []).every(({ key, operator, values = [] }) => {
    const present = Object.prototype.hasOwnProperty.call(labels, key);
    switch (operator) {
      case 'In':
        return present && values.includes(labels[key]);
      case 'NotIn':
        return values.length > 0 && (!present || !values.includes(labels[key]));
      case 'Exists':
        return present;
      case 'DoesNotExist':
        return !present;
      default:
        return false;
    }
  });
}

/** A selector identifies candidates. Only a status record identifies a specific execution. */
export function matchWorkload(
  experiment: Experiment,
  workload: Workload,
  children: Workload[] = [],
  { targets, records } = describeExperiment(experiment),
  nodeLabels?: NodeLabels
): 'Selected' | 'Recorded' | undefined {
  const { kind, metadata } = workload;
  const namespace = kind === 'Namespace' ? metadata.name : metadata.namespace;
  if (!namespace || !workloadKinds.includes(kind) || experiment.spec.remoteCluster) return;

  const pods = kind === 'Pod' ? [workload] : children;
  const recorded = records.some(record => {
    if (record.namespace !== namespace) return false;
    if (kind === 'Namespace') return true;
    return pods.some(({ metadata: pod }) => {
      if (record.pod !== pod.name) return false;
      // StatefulSets reuse pod names. Discard records whose operations
      // all predate this pod, even if its owner and labels still match.
      if (!pod.creationTimestamp || !record.events?.length) return true;
      const created = Date.parse(pod.creationTimestamp);
      return !record.events.every(event => Date.parse(event.timestamp) < created);
    });
  });
  if (recorded) return 'Recorded';

  for (const target of targets) {
    if (target.remoteCluster) continue;
    const { selector } = target;
    let namedPods: string[] | undefined;
    // An explicit pod list takes precedence even over the namespace selector.
    if (selector.pods && Object.keys(selector.pods).length) {
      namedPods = selector.pods[namespace];
      if (!Array.isArray(namedPods) || !namedPods.length) continue;
    } else if (!matchesNamespace(selector, namespace, experiment.metadata.namespace)) continue;
    const matches = (pod: Workload) => matchesPod(target, pod, nodeLabels, namedPods);
    if (kind === 'Namespace' || matches(workload) || children.some(matches)) return 'Selected';
  }
}
