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

import { describeExperiment, type Experiment, type Selector } from './experiments';

export const workloadKinds = ['Pod', 'Deployment', 'StatefulSet', 'Namespace'];

interface PodMetadata {
  uid?: string;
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
  nodeName?: string;
  restartPolicy?: string;
  schedulerName?: string;
  serviceAccountName?: string;
}

export interface Workload {
  kind: string;
  metadata: PodMetadata & { name: string; namespace?: string };
  spec?: PodSpec & { template?: { metadata?: PodMetadata; spec?: PodSpec } };
  status?: { phase?: string; podIP?: string; nominatedNodeName?: string };
}

function matchesMap(actual?: Record<string, string>, required?: Record<string, string>) {
  return Object.entries(required ?? {}).every(([key, value]) => actual?.[key] === value);
}

function matchesPod(selector: Selector, workload: Workload) {
  const isPod = workload.kind === 'Pod';
  const metadata = isPod ? workload.metadata : workload.spec?.template?.metadata;
  const spec = isPod ? workload.spec : workload.spec?.template?.spec;
  const status = isPod ? workload.status : undefined;
  const labels = metadata?.labels ?? {};
  // Node labels belong to a separate resource. Never assume they match.
  if (Object.keys(selector.nodeSelectors ?? {}).length) return false;
  if (selector.nodes?.length && !selector.nodes.includes(spec?.nodeName)) return false;
  if (selector.podPhaseSelectors?.length && !selector.podPhaseSelectors.includes(status?.phase)) {
    return false;
  }
  const fields = {
    'metadata.name': isPod ? workload.metadata.name : undefined,
    'metadata.namespace': workload.metadata.namespace,
    'spec.nodeName': spec?.nodeName,
    'spec.restartPolicy': spec?.restartPolicy,
    'spec.schedulerName': spec?.schedulerName,
    'spec.serviceAccountName': spec?.serviceAccountName,
    'status.phase': status?.phase,
    'status.podIP': status?.podIP,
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
  children: Workload[] = []
): 'Selected' | 'Recorded' | undefined {
  const { kind, metadata } = workload;
  const namespace = kind === 'Namespace' ? metadata.name : metadata.namespace;
  if (!namespace || !workloadKinds.includes(kind) || experiment.spec.remoteCluster) return;

  const { targets, records } = describeExperiment(experiment);
  const recorded = records.some(
    record =>
      record.namespace === namespace &&
      (kind === 'Namespace' ||
        (kind === 'Pod' && record.pod === metadata.name) ||
        children.some(pod => pod.metadata.name === record.pod))
  );
  if (recorded) return 'Recorded';

  for (const { selector, remoteCluster } of targets) {
    if (remoteCluster) continue;
    // An explicit pod list takes precedence even over the namespace selector.
    if (selector.pods && Object.keys(selector.pods).length) {
      const names = selector.pods[namespace];
      if (!Array.isArray(names) || !names.length) continue;
      if (
        kind === 'Namespace' ||
        (kind === 'Pod' && names.includes(metadata.name)) ||
        children.some(pod => names.includes(pod.metadata.name))
      ) {
        return 'Selected';
      }
      continue;
    }
    const namespaces = selector.namespaces?.length
      ? selector.namespaces
      : [experiment.metadata.namespace];
    if (!namespaces.includes(namespace)) continue;
    const fieldNamespace = selector.fieldSelectors?.['metadata.namespace'];
    if (fieldNamespace !== undefined && fieldNamespace !== namespace) continue;
    if (
      kind === 'Namespace' ||
      matchesPod(selector, workload) ||
      children.some(pod => matchesPod(selector, pod))
    )
      return 'Selected';
  }
}
