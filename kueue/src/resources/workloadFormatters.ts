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

import type { KubeOwnerReference } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import { kueueApiGroup } from '../utils/kueueApi';
import type { FlavorUsage, KueueCondition, ResourceGroup, ResourceQuantity } from './clusterQueue';
import type {
  Admission,
  AdmissionCheckState,
  PodSet,
  PodSetRequest,
  ReclaimablePod,
  RequeueState,
  ResourceList,
  TopologyAssignment,
  TopologyAssignmentSliceLevelValues,
  TopologyAssignmentSlicePodCounts,
  WorkloadConditionLike,
  WorkloadSpec,
} from './workload';

const CONDITION_TYPES = {
  admitted: 'Admitted',
  quotaReserved: 'QuotaReserved',
  finished: 'Finished',
  podsReady: 'PodsReady',
  evicted: 'Evicted',
  preempted: 'Preempted',
  requeued: 'Requeued',
  deactivationTarget: 'DeactivationTarget',
  waitingForReplacementPods: 'WaitingForReplacementPods',
} as const;

/** Render text values with the plugin's standard empty-value fallback. */
export function renderText(value?: string | null) {
  return value || '-';
}

/** Render a numeric value while preserving explicit zero values. */
export function renderNumber(value?: number | null) {
  return value ?? '-';
}

/** Render a boolean as a short user-facing value. */
export function renderBoolean(value?: boolean | null) {
  if (value === undefined || value === null) {
    return '-';
  }

  return value ? 'Yes' : 'No';
}

/** Render Workload priority while preserving priority 0. */
export function renderPriority(priority?: number | null) {
  return renderNumber(priority);
}

/** Render the LocalQueue name referenced by a Workload. */
export function renderQueueName(queueName?: string) {
  return renderText(queueName);
}

/** Normalized priority class reference combining v1beta2 priorityClassRef and v1beta1 fields. */
export interface NormalizedPriorityClassRef {
  /** API group of the referenced priority class. */
  group?: string;
  /** Kind of the referenced priority class. */
  kind?: string;
  /** Name of the referenced priority class. */
  name?: string;
  /** Whether the reference resolves to a Kueue WorkloadPriorityClass with a valid name. */
  isWorkloadPriorityClass: boolean;
}

/** v1beta1 `spec.priorityClassSource` values and the group/kind each one refers to. */
const LEGACY_PRIORITY_CLASS_SOURCES: Record<string, { group: string; kind: string }> = {
  [`${kueueApiGroup}/workloadpriorityclass`]: {
    group: kueueApiGroup,
    kind: 'WorkloadPriorityClass',
  },
  'scheduling.k8s.io/priorityclass': {
    group: 'scheduling.k8s.io',
    kind: 'PriorityClass',
  },
};

/**
 * Normalize v1beta2 `spec.priorityClassRef` and v1beta1 `spec.priorityClassSource` /
 * `spec.priorityClassName` into a consistent structure across Workload API versions.
 */
export function normalizePriorityClassRef(
  spec: Pick<WorkloadSpec, 'priorityClassRef' | 'priorityClassName' | 'priorityClassSource'> = {}
): NormalizedPriorityClassRef {
  const ref = spec.priorityClassRef;
  const legacySource = spec.priorityClassSource
    ? LEGACY_PRIORITY_CLASS_SOURCES[spec.priorityClassSource]
    : undefined;

  const group = ref?.group || legacySource?.group;
  const kind = ref?.kind || legacySource?.kind;
  const name = resolvePriorityClassName(spec);

  return {
    group,
    kind,
    name,
    isWorkloadPriorityClass:
      group === kueueApiGroup && kind === 'WorkloadPriorityClass' && Boolean(name),
  };
}

/** Render the current priority class reference name for a Workload. */
export function renderPriorityClassName(priorityClassName?: string) {
  return renderText(priorityClassName);
}

/** Priority class fields present on either the v1beta2 or v1beta1 WorkloadSpec shape. */
export interface PriorityClassCompatSpec {
  /** v1beta2 priority class reference. */
  priorityClassRef?: { name?: string };
  /** v1beta1 priority class name, replaced by `priorityClassRef.name` in v1beta2. */
  priorityClassName?: string;
}

/** Resolve the priority class name from the v1beta2 or v1beta1 WorkloadSpec shape. */
export function resolvePriorityClassName(spec: PriorityClassCompatSpec) {
  return spec.priorityClassRef?.name || spec.priorityClassName;
}

/** Accumulated past execution time fields present on either API version's WorkloadStatus. */
export interface AccumulatedPastExecutionTimeCompatStatus {
  /** v1beta2 accumulated past execution time, correctly spelled. */
  accumulatedPastExecutionTimeSeconds?: number;
  /** v1beta1 accumulated past execution time, misspelled in Kueue's own wire format. */
  accumulatedPastExexcutionTimeSeconds?: number;
}

/** Resolve accumulated past execution time from the v1beta2 or v1beta1 WorkloadStatus shape. */
export function resolveAccumulatedPastExecutionTimeSeconds(
  status: AccumulatedPastExecutionTimeCompatStatus
) {
  return status.accumulatedPastExecutionTimeSeconds ?? status.accumulatedPastExexcutionTimeSeconds;
}

/** Find a named Workload condition from status.conditions. */
export function findWorkloadCondition<T extends WorkloadConditionLike>(
  conditions: T[] = [],
  type: string
) {
  return conditions.find(condition => condition.type === type);
}

/**
 * Render whether Kueue has admitted a Workload. status.admission is set on quota
 * reservation, before admission checks pass, so only the Admitted condition counts.
 * Kueue does not add that condition until it admits, so a missing one means No.
 */
export function renderAdmittedStatus(conditions: WorkloadConditionLike[] = []) {
  const status = findWorkloadCondition(conditions, CONDITION_TYPES.admitted)?.status;

  if (status === 'True') {
    return 'Yes';
  }

  if (status === undefined || status === 'False') {
    return 'No';
  }

  return 'Unknown';
}

/**
 * Render whether the workload's associated job finished.
 * Kueue only adds the Finished condition, with status True, once the Workload finishes,
 * so a missing one means No.
 */
export function renderFinishedStatus(conditions: WorkloadConditionLike[] = []) {
  const status = findWorkloadCondition(conditions, CONDITION_TYPES.finished)?.status;

  if (status === 'True') {
    return 'Yes';
  }

  if (status === undefined || status === 'False') {
    return 'No';
  }

  return 'Unknown';
}

/** Render a readable Workload status from Kueue condition types and reasons. */
export function renderWorkloadStatus(conditions: WorkloadConditionLike[] = [], active?: boolean) {
  if (active === false) {
    return 'Deactivated';
  }

  if (isConditionTrue(conditions, CONDITION_TYPES.finished)) {
    return 'Finished';
  }

  const evictedCondition = findWorkloadCondition(conditions, CONDITION_TYPES.evicted);
  if (evictedCondition?.status === 'True') {
    return evictedCondition.reason || 'Evicted';
  }

  if (isConditionTrue(conditions, CONDITION_TYPES.preempted)) {
    return 'Preempted';
  }

  if (isConditionTrue(conditions, CONDITION_TYPES.deactivationTarget)) {
    return 'Deactivated';
  }

  if (isConditionTrue(conditions, CONDITION_TYPES.admitted)) {
    if (isConditionTrue(conditions, CONDITION_TYPES.podsReady)) {
      return 'Running';
    }
    if (isConditionTrue(conditions, CONDITION_TYPES.waitingForReplacementPods)) {
      return 'Waiting for replacement pods';
    }
    return 'Admitted';
  }

  const quotaReservedCondition = findWorkloadCondition(conditions, CONDITION_TYPES.quotaReserved);
  if (quotaReservedCondition?.status === 'False') {
    return quotaReservedCondition.reason || 'Pending';
  }

  const admittedCondition = findWorkloadCondition(conditions, CONDITION_TYPES.admitted);
  if (admittedCondition?.status === 'False') {
    return admittedCondition.reason || 'Pending';
  }

  if (
    quotaReservedCondition?.status === 'True' ||
    isConditionTrue(conditions, CONDITION_TYPES.requeued)
  ) {
    return 'Pending';
  }

  return 'Unknown';
}

/** Render a compact summary of Workload podSets for list cells. */
export function renderPodSetsSummary(podSets: PodSet[] = []) {
  if (podSets.length === 0) {
    return '-';
  }

  return podSets.map(podSet => `${podSet.name || 'main'} (${podSet.count ?? 1})`).join(', ');
}

/** Render all requests from a PodSet's containers as readable text. */
export function renderPodSetRequests(podSet: PodSet) {
  const containers = [
    ...(podSet.template?.spec?.initContainers || []),
    ...(podSet.template?.spec?.containers || []),
  ];
  const requests = containers
    .map(container => {
      const resourceRequests = renderResourceList(container.resources?.requests);

      if (resourceRequests === '-') {
        return undefined;
      }

      return `${container.name}: ${resourceRequests}`;
    })
    .filter((value): value is string => !!value);

  return requests.length > 0 ? requests.join('; ') : '-';
}

/** Render a Kubernetes ResourceList as comma-separated resource quantities. */
export function renderResourceList(resources?: ResourceList) {
  const entries = Object.entries(resources || {}).filter(([, value]) => value !== undefined);

  if (entries.length === 0) {
    return '-';
  }

  return entries
    .sort(([resourceA], [resourceB]) => resourceA.localeCompare(resourceB))
    .map(([resource, value]) => `${resource}=${value}`)
    .join(', ');
}

/** Render Kubernetes labels or annotations as compact key-value text. */
export function renderStringMap(values?: Record<string, string>) {
  const entries = Object.entries(values || {});

  if (entries.length === 0) {
    return '-';
  }

  return entries
    .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');
}

/** Render assigned ClusterQueue from Workload admission. */
export function renderAdmissionClusterQueue(admission?: Admission) {
  return renderText(admission?.clusterQueue);
}

/** Render unique ResourceFlavor names assigned by Workload admission. */
export function renderAdmissionFlavors(admission?: Admission) {
  const flavors = getAdmissionFlavorNames(admission);

  return flavors.length > 0 ? flavors.join(', ') : '-';
}

/** Return unique ResourceFlavor names assigned by Workload admission. */
export function getAdmissionFlavorNames(admission?: Admission) {
  const flavors =
    admission?.podSetAssignments?.flatMap(assignment => Object.values(assignment.flavors || {})) ||
    [];

  return Array.from(new Set(flavors)).filter(Boolean).sort();
}

/** Render a concise admission assignment summary. */
export function renderAdmissionSummary(admission?: Admission) {
  if (!admission) {
    return '-';
  }

  const clusterQueue = renderAdmissionClusterQueue(admission);
  const flavors = renderAdmissionFlavors(admission);
  const assignments = admission.podSetAssignments?.length || 0;
  const assignmentLabel = assignments === 1 ? 'pod set assignment' : 'pod set assignments';

  return `ClusterQueue ${clusterQueue}; ${flavors}; ${assignments} ${assignmentLabel}`;
}

/** Render reclaimable pod counts for a Workload. */
export function renderReclaimablePodsSummary(reclaimablePods: ReclaimablePod[] = []) {
  if (reclaimablePods.length === 0) {
    return '-';
  }

  return reclaimablePods
    .map(reclaimablePod => `${reclaimablePod.name}: ${reclaimablePod.count}`)
    .join(', ');
}

/** Maximum number of topology domains rendered before summarising the rest. */
const MAX_TOPOLOGY_DOMAINS = 20;

/** Resolve one domain's value for a slice level, without expanding the whole level. */
function getSliceLevelValue(level: TopologyAssignmentSliceLevelValues, domainIndex: number) {
  if (level.universal !== undefined) {
    return level.universal;
  }

  const individual = level.individual;
  const root = individual?.roots?.[domainIndex];

  return root === undefined ? '-' : `${individual?.prefix ?? ''}${root}${individual?.suffix ?? ''}`;
}

/** Resolve one domain's pod count for a slice, without expanding the whole list. */
function getSlicePodCount(podCounts: TopologyAssignmentSlicePodCounts | undefined, index: number) {
  return podCounts?.universal ?? podCounts?.individual?.[index] ?? '-';
}

/** Render one domain as "values (count)". */
function renderTopologyDomain(values: string[], count: number | string) {
  return `${values.length === 0 ? '-' : values.join('/')} (${count})`;
}

/**
 * Render a Workload pod set assignment's topology placement, from either the v1beta2 slices
 * or the v1beta1 domains shape. A slice's domainCount can be huge while the object stays tiny
 * (universal values), so only the first MAX_TOPOLOGY_DOMAINS domains are resolved.
 */
export function renderTopologyAssignment(topologyAssignment?: TopologyAssignment) {
  if (!topologyAssignment) {
    return '-';
  }

  const rendered: string[] = [];
  let total = 0;

  for (const slice of topologyAssignment.slices ?? []) {
    const domainCount = Math.max(slice.domainCount ?? 0, 0);
    total += domainCount;

    for (let i = 0; i < domainCount && rendered.length < MAX_TOPOLOGY_DOMAINS; i++) {
      const values = (slice.valuesPerLevel ?? []).map(level => getSliceLevelValue(level, i));
      rendered.push(renderTopologyDomain(values, getSlicePodCount(slice.podCounts, i)));
    }
  }

  for (const domain of topologyAssignment.domains ?? []) {
    total++;

    if (rendered.length < MAX_TOPOLOGY_DOMAINS) {
      rendered.push(renderTopologyDomain(domain.values ?? [], domain.count ?? '-'));
    }
  }

  if (rendered.length === 0) {
    return '-';
  }

  const omitted = total - rendered.length;
  const domains = rendered.join(', ') + (omitted > 0 ? `, +${omitted} more` : '');
  const levels = (topologyAssignment.levels ?? []).join(' > ');

  return levels ? `${levels}: ${domains}` : domains;
}

/** Render requeue state as count and next requeue time. */
export function renderRequeueState(requeueState?: RequeueState) {
  if (!requeueState) {
    return '-';
  }

  const values = [
    requeueState.count !== undefined ? `Count: ${requeueState.count}` : undefined,
    requeueState.requeueAt ? `Requeue at: ${requeueState.requeueAt}` : undefined,
  ].filter(Boolean);

  return values.length > 0 ? values.join('; ') : '-';
}

/** Render owner references without dumping raw objects. */
export function renderOwnerReferences(ownerReferences: KubeOwnerReference[] = []) {
  if (ownerReferences.length === 0) {
    return '-';
  }

  return ownerReferences.map(reference => `${reference.kind}/${reference.name}`).join(', ');
}

const WAITING_FOR_PODS_READY =
  'Kueue is waiting for other admitted Workloads to become ready first.';

const QUOTA_RESERVED_REASONS: Record<string, string> = {
  Pending: 'Kueue has not reserved quota for this Workload yet.',
  WaitingForQuota: 'There is not enough unused quota in the ClusterQueue or its Cohort right now.',
  ExceedsMaxQuota:
    'The Workload requests more than the ClusterQueue could ever provide, even with borrowing.',
  NoMatchingFlavor:
    "No ResourceFlavor in the ClusterQueue matches this Workload's node selectors or tolerations.",
  TopologyPlacementFailed: "The Workload's topology request cannot be satisfied.",
  WaitingForPreemptedWorkloads:
    'Kueue preempted other Workloads to make room and is waiting for them to release quota.',
  Misconfigured:
    'Kueue cannot admit this Workload because required queue or Workload configuration is missing, invalid, or inactive.',
  Inadmissible:
    'Kueue considers this Workload inadmissible because required configuration is missing, invalid, or inactive.',
  Suspended: 'The LocalQueue or ClusterQueue is stopped or otherwise inactive.',
  PendingEvaluation: 'The Workload is queued but Kueue has not evaluated it yet.',
  WaitingForPodsReady: WAITING_FOR_PODS_READY,
  // Reported instead of WaitingForPodsReady while UnadmittedWorkloadsObservability is off.
  Waiting: WAITING_FOR_PODS_READY,
  OnHold: 'The Workload is intentionally on hold.',
  AdmissionGated: 'An admission or preemption gate is blocking this Workload.',
};

const UNSATISFIED_CHECKS =
  'Quota is reserved, but not every AdmissionCheck on the ClusterQueue has passed.';

const ADMITTED_REASONS: Record<string, string> = {
  UnsatisfiedAdmissionChecks: UNSATISFIED_CHECKS,
  // Reported instead of UnsatisfiedAdmissionChecks while UnadmittedWorkloadsObservability is off.
  UnsatisfiedChecks: UNSATISFIED_CHECKS,
  PendingDelayedTopologyRequests:
    'Quota is reserved, and Kueue is still computing the delayed topology assignment.',
};

const EVICTED_REASONS: Record<string, string> = {
  Preempted: 'A higher-priority Workload or quota reclamation preempted this Workload.',
  PodsReadyTimeout: 'The pods did not become ready within the waitForPodsReady timeout.',
  AdmissionCheck: 'An AdmissionCheck asked Kueue to evict this Workload.',
  ClusterQueueStopped: 'The ClusterQueue was stopped.',
  LocalQueueStopped: 'The LocalQueue was stopped.',
  Deactivated: 'The Workload was deactivated (spec.active is false).',
  InactiveWorkload: 'The Workload was deactivated (spec.active is false).',
  NodeFailures: 'Nodes running the Workload failed.',
  MaximumExecutionTimeExceeded: 'The Workload ran longer than its maximum execution time.',
};

/** What is currently stopping a Workload from being admitted, derived from its status. */
export interface WorkloadBlocker {
  /** Short stage label. */
  stage:
    | 'Evicted'
    | 'Deactivated'
    | 'Not evaluated'
    | 'Waiting for quota'
    | 'Admission checks'
    | 'Topology assignment';
  /** Condition reason reported by Kueue. */
  reason?: string;
  /** Plain-English meaning of the reason, when known. */
  explanation?: string;
  /** Kueue's own condition message. */
  message?: string;
  /** Admission checks that are not Ready yet. */
  pendingAdmissionChecks: AdmissionCheckState[];
  /** When Kueue will requeue the Workload after a backoff. */
  requeueAt?: string;
}

/**
 * Explain why a Workload is not admitted, or return null when nothing is blocking it.
 * A missing QuotaReserved condition means Kueue has not looked at the Workload yet,
 * which is different from QuotaReserved=False where Kueue looked and refused.
 */
export function getWorkloadBlocker(
  conditions: WorkloadConditionLike[] = [],
  admissionChecksOrNull?: AdmissionCheckState[] | null,
  requeueState?: RequeueState,
  active?: boolean,
  admission?: Admission
): WorkloadBlocker | null {
  // A default parameter only covers undefined; status.admissionChecks can also be null.
  const admissionChecks = admissionChecksOrNull ?? [];
  if (isConditionTrue(conditions, CONDITION_TYPES.finished)) {
    return null;
  }

  const base = { pendingAdmissionChecks: [], requeueAt: requeueState?.requeueAt };

  const evicted = findWorkloadCondition(conditions, CONDITION_TYPES.evicted);

  const deactivationTarget = findWorkloadCondition(conditions, CONDITION_TYPES.deactivationTarget);

  // Kueue sets DeactivationTarget first and only later patches spec.active to false.
  if (active === false || deactivationTarget?.status === 'True') {
    const details = evicted?.status === 'True' ? evicted : deactivationTarget;
    const byAdmissionCheck =
      details?.reason === 'AdmissionCheck' || details?.reason === 'DeactivatedDueToAdmissionCheck';
    return {
      ...base,
      stage: 'Deactivated',
      reason: details?.reason,
      explanation:
        active === false
          ? 'spec.active is false, so Kueue will not admit this Workload.'
          : 'Kueue is deactivating this Workload and will set spec.active to false.',
      message: details?.message,
      // Eviction resets every check to Pending, so a Rejected one is no longer marked as such.
      pendingAdmissionChecks: byAdmissionCheck
        ? admissionChecks.filter(check => check.state !== 'Ready')
        : [],
    };
  }

  if (evicted?.status === 'True') {
    return {
      ...base,
      stage: 'Evicted',
      reason: evicted.reason,
      explanation: evicted.reason ? EVICTED_REASONS[evicted.reason] : undefined,
      message: evicted.message,
      // A check moving to Retry evicts the Workload, so show which checks are still not Ready.
      pendingAdmissionChecks:
        evicted.reason === 'AdmissionCheck'
          ? admissionChecks.filter(check => check.state !== 'Ready')
          : [],
    };
  }

  if (isConditionTrue(conditions, CONDITION_TYPES.admitted)) {
    return null;
  }

  const quotaReserved = findWorkloadCondition(conditions, CONDITION_TYPES.quotaReserved);

  if (!quotaReserved) {
    return {
      ...base,
      stage: 'Not evaluated',
      explanation:
        'Kueue has not tried to reserve quota for this Workload yet, so it has not been refused. ' +
        'It is usually queued behind other Workloads.',
    };
  }

  if (quotaReserved.status !== 'True') {
    return {
      ...base,
      stage: quotaReserved.reason === 'PendingEvaluation' ? 'Not evaluated' : 'Waiting for quota',
      reason: quotaReserved.reason,
      explanation: quotaReserved.reason ? QUOTA_RESERVED_REASONS[quotaReserved.reason] : undefined,
      message: quotaReserved.message,
    };
  }

  const admitted = findWorkloadCondition(conditions, CONDITION_TYPES.admitted);
  const pendingAdmissionChecks = admissionChecks.filter(check => check.state !== 'Ready');
  // With UnadmittedWorkloadsObservability off, Kueue leaves Admitted unset, so read the assignments.
  const topologyPending = admission?.podSetAssignments?.some(
    assignment => !assignment.topologyAssignment && assignment.delayedTopologyRequest === 'Pending'
  );

  if (
    admitted?.reason === 'PendingDelayedTopologyRequests' ||
    (topologyPending && pendingAdmissionChecks.length === 0)
  ) {
    return {
      ...base,
      stage: 'Topology assignment',
      reason: admitted?.reason,
      explanation: ADMITTED_REASONS.PendingDelayedTopologyRequests,
      message: admitted?.message,
    };
  }

  return {
    ...base,
    stage: 'Admission checks',
    reason: admitted?.reason,
    // Kueue leaves Admitted unset while checks are pending, so fall back to that explanation.
    explanation: ADMITTED_REASONS[admitted?.reason || 'UnsatisfiedAdmissionChecks'],
    message: admitted?.message,
    pendingAdmissionChecks,
  };
}

/** One stage of a Workload's lifecycle, as drawn on the detail page timeline. */
export interface WorkloadTimelineStep {
  /** Stage name. */
  label: string;
  /**
   * done: reached; failed: finished with a failure; current: what the Workload waits on now;
   * deactivated: the stage it would wait on, but it is deactivated so Kueue will not admit it;
   * skipped: never reached before the Workload finished; untracked: Kueue reports no PodsReady
   * condition, so readiness is unknown; pending: not reached yet.
   */
  state: 'done' | 'failed' | 'current' | 'deactivated' | 'skipped' | 'untracked' | 'pending';
  /** When the stage was reached. */
  time?: string;
  /** Milliseconds since `durationFrom`, or for the current stage, how long it has waited so far. */
  durationMs?: number;
  /** The stage, Evicted, or readiness loss that `durationMs` is measured from. */
  durationFrom?: string;
  /** Condition reason reported by Kueue. */
  reason?: string;
  /** Kueue's own condition message. */
  message?: string;
}

/** The lifecycle timeline of a Workload and its last eviction, if it is evicted now. */
export interface WorkloadTimeline {
  /** Created, QuotaReserved, Admitted, PodsReady and Finished, in order. */
  steps: WorkloadTimelineStep[];
  /** The Evicted condition while it is True. */
  eviction?: KueueCondition;
}

const TIMELINE_STAGES = [
  { type: CONDITION_TYPES.quotaReserved, label: 'Quota reserved' },
  { type: CONDITION_TYPES.admitted, label: 'Admitted' },
  { type: CONDITION_TYPES.podsReady, label: 'Pods ready' },
  { type: CONDITION_TYPES.finished, label: 'Finished' },
];

// Finished reasons that mean the Workload failed rather than succeeded.
const FAILED_FINISH_REASONS = ['Failed', 'FailedToStart'];

function elapsedMs(from?: string, to?: string | number) {
  if (!from || to === undefined) {
    return undefined;
  }

  const elapsed = new Date(to).getTime() - new Date(from).getTime();
  return Number.isNaN(elapsed) || elapsed < 0 ? undefined : elapsed;
}

/**
 * Build a Workload's lifecycle timeline from its conditions.
 * Kubernetes keeps only the latest transition of each condition, so a Workload that was
 * evicted and admitted again shows the times of its latest attempt, not the first one.
 */
export function getWorkloadTimeline(
  createdAt?: string,
  conditions: KueueCondition[] = [],
  active?: boolean,
  now: number = Date.now()
): WorkloadTimeline {
  const finished = isConditionTrue(conditions, CONDITION_TYPES.finished);
  // Kueue sets DeactivationTarget first and only later patches spec.active to false.
  const deactivated =
    active === false || isConditionTrue(conditions, CONDITION_TYPES.deactivationTarget);
  const evicted = findWorkloadCondition(conditions, CONDITION_TYPES.evicted);
  const eviction = evicted?.status === 'True' ? evicted : undefined;

  const steps: WorkloadTimelineStep[] = [{ label: 'Created', state: 'done', time: createdAt }];
  let previousTime = createdAt;
  let previousLabel = 'Created';
  let waiting = false;

  for (const { type, label } of TIMELINE_STAGES) {
    const condition = findWorkloadCondition(conditions, type);

    if (!waiting && condition?.status === 'True') {
      const time = condition.lastTransitionTime;
      steps.push({
        label,
        state:
          type === CONDITION_TYPES.finished && FAILED_FINISH_REASONS.includes(condition.reason)
            ? 'failed'
            : 'done',
        time,
        durationMs: elapsedMs(previousTime, time),
        durationFrom: previousLabel,
        reason: condition.reason,
        message: condition.message,
      });
      previousTime = time || previousTime;
      previousLabel = label;
    } else if (!waiting && type === CONDITION_TYPES.podsReady && !condition) {
      // Without a PodsReady condition readiness is unknown, so move on to Finished.
      steps.push({ label, state: 'untracked' });
    } else if (!waiting && condition?.reason === 'WaitForRecovery' && finished) {
      // The pods were ready before they failed; only the time they became ready is lost.
      steps.push({ label, state: 'done', reason: condition.reason, message: condition.message });
    } else if (finished) {
      steps.push({ label, state: type === CONDITION_TYPES.finished ? 'done' : 'skipped' });
    } else if (!waiting && deactivated) {
      waiting = true;
      steps.push({ label, state: 'deactivated' });
    } else if (!waiting) {
      waiting = true;
      let waitingSince = previousTime;
      let waitingFrom = previousLabel;
      // An eviction sends the Workload back to the queue, so it has waited since then.
      if (elapsedMs(waitingSince, eviction?.lastTransitionTime) !== undefined) {
        waitingSince = eviction?.lastTransitionTime;
        waitingFrom = 'Evicted';
      }
      // PodsReady turns False with WaitForRecovery when a ready Pod fails after admission.
      if (
        condition?.reason === 'WaitForRecovery' &&
        elapsedMs(waitingSince, condition.lastTransitionTime) !== undefined
      ) {
        waitingSince = condition.lastTransitionTime;
        waitingFrom = 'readiness loss';
      }
      steps.push({
        label,
        state: 'current',
        durationMs: elapsedMs(waitingSince, now),
        durationFrom: waitingFrom,
        reason: condition?.reason,
        message: condition?.message,
      });
    } else {
      steps.push({ label, state: 'pending' });
    }
  }

  return { steps, eviction };
}

/** Build route params for a namespaced Workload detail link. */
export function getWorkloadDetailRouteParams(namespace?: string, name?: string) {
  return {
    namespace: namespace || '',
    name: name || '',
  };
}

function isConditionTrue(conditions: WorkloadConditionLike[], type: string) {
  return findWorkloadCondition(conditions, type)?.status === 'True';
}

/** One entry of the visibility API's PendingWorkloadsSummary. */
export interface PendingWorkloadSummaryItem {
  /** Workload metadata (name, namespace, owners). */
  metadata: { name: string; namespace?: string; creationTimestamp?: string };
  /** Workload priority. */
  priority?: number;
  /** LocalQueue the Workload was submitted to. */
  localQueueName?: string;
  /** Zero-based position among the ClusterQueue's pending Workloads. */
  positionInClusterQueue: number;
  /** Zero-based position among the LocalQueue's pending Workloads. */
  positionInLocalQueue: number;
}

/**
 * Describe where a pending Workload sits in its queues, or return null when the
 * visibility API does not list it (already reserved quota, or beyond the response limit).
 */
export function renderQueuePosition(
  items: PendingWorkloadSummaryItem[] = [],
  name: string,
  namespace?: string
): string | null {
  const item = items.find(
    entry => entry.metadata.name === name && (!namespace || entry.metadata.namespace === namespace)
  );

  if (!item) {
    return null;
  }

  return `${item.positionInLocalQueue + 1} in its LocalQueue, ${
    item.positionInClusterQueue + 1
  } in its ClusterQueue`;
}

const quantitySuffixes: Record<string, number> = {
  n: 1e-9,
  u: 1e-6,
  m: 1e-3,
  '': 1,
  k: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
  P: 1e15,
  E: 1e18,
  Ki: 2 ** 10,
  Mi: 2 ** 20,
  Gi: 2 ** 30,
  Ti: 2 ** 40,
  Pi: 2 ** 50,
  Ei: 2 ** 60,
};

const quantityPattern = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-Z]*)$/;

/** Parse a Kubernetes quantity such as 500m, 2Gi or 1e3; unknown formats parse as NaN. */
export function parseQuantity(quantity?: ResourceQuantity) {
  if (typeof quantity === 'number') {
    return quantity;
  }
  const match = quantityPattern.exec((quantity ?? '').trim());
  const multiplier = match ? quantitySuffixes[match[2]] : undefined;
  return match && multiplier !== undefined ? Number(match[1]) * multiplier : NaN;
}

/** Format an amount of a resource for display without hiding small differences. */
export function formatQuantity(resource: string, value: number) {
  const round = (amount: number) => String(Math.round(amount * 100) / 100);
  if (resource === 'memory' || resource.includes('storage')) {
    // Prefer the largest unit that shows the amount exactly, so 1Gi plus 1Mi
    // reads as 1025Mi rather than looking equal to a quota of 1Gi.
    for (const unit of ['Ei', 'E', 'Pi', 'P', 'Ti', 'T', 'Gi', 'G', 'Mi', 'M', 'Ki', 'k']) {
      const amount = value / quantitySuffixes[unit];
      if (amount >= 1 && Number(round(amount)) === amount) {
        return round(amount) + unit;
      }
    }
    // No unit shows it exactly, so fall through to plain bytes rather than
    // rounding 1Gi plus 1 byte down to 1Gi.
  }
  if (resource === 'cpu' && value > 0 && value < 1) {
    return `${Math.round(value * 1000)}m`;
  }
  // Keep millicores so a 1001m request does not look equal to a quota of 1.
  return resource === 'cpu' ? String(Math.round(value * 1000) / 1000) : round(value);
}

/** One resource a pending Workload asks for, against one flavor its ClusterQueue offers. */
export interface QuotaFitRow {
  resource: string;
  /** ResourceFlavor name; undefined when no resource group of the ClusterQueue covers it. */
  flavor?: string;
  requested: number;
  /** Nominal quota of the flavor; 0 when no resource group covers the resource. */
  quota: number;
  /** Nominal quota minus what is reserved, never below zero. */
  free: number;
  fits: boolean;
  /** The request is above the nominal quota, so it cannot fit even in an empty ClusterQueue. */
  aboveQuota: boolean;
}

/**
 * Whether a request fits in what is free. Quantities are parsed to floating point, so
 * 100m + 200m comes out a hair above 300m; allow 1n of slack, the finest step a Kubernetes
 * quantity can express. Byte amounts are whole numbers and so stay exact.
 */
function fitsIn(requested: number, free: number) {
  return requested - free < 1e-9;
}

/**
 * Round a nominal quota up the way Kueue does when it loads a ClusterQueue: CPU to whole
 * millicores, every other resource to whole units. A 1.1Gi quota then allows 1181116007
 * bytes rather than 1181116006.4, so an exact-fit request is not marked above quota.
 * The ceiling is taken from the exact digits of the quantity, because parsing to floating
 * point can drop a real fraction, such as the 1m in 1Ti plus 1m.
 */
function roundNominalQuota(resource: string, quantity: ResourceQuantity = 0) {
  const match = quantityPattern.exec(String(quantity).trim());
  const multiplier = match ? quantitySuffixes[match[2]] : undefined;
  if (!match || multiplier === undefined) {
    return NaN;
  }
  const [, sign, whole, fraction, exponent = '0'] =
    /^([+-]?)(\d*)\.?(\d*)(?:[eE]([+-]?\d+))?$/.exec(match[1])!;
  const binary = match[2].endsWith('i');
  const digits = resource === 'cpu' ? 3 : 0;
  // value = whole.fraction * 10^exponent * suffix * 10^digits, as an exact fraction.
  const power =
    Number(exponent) - fraction.length + digits + (binary ? 0 : Math.round(Math.log10(multiplier)));
  let numerator = BigInt(whole + fraction) * BigInt(binary ? multiplier : 1);
  let denominator = BigInt(1);
  if (power >= 0) {
    numerator *= BigInt(10) ** BigInt(power);
  } else {
    denominator = BigInt(10) ** BigInt(-power);
  }
  const rounded =
    sign === '-' ? -(numerator / denominator) : (numerator + denominator - BigInt(1)) / denominator;
  return Number(rounded) / 10 ** digits;
}

/**
 * Compare what a Workload requests with what its ClusterQueue has left, per resource and
 * flavor. Requests are summed over the PodSets. Quota that could be borrowed from the
 * cohort is not counted, since it depends on the other ClusterQueues.
 */
export function getQuotaFitRows(
  requests?: PodSetRequest[] | null,
  resourceGroups?: ResourceGroup[] | null,
  reservation?: FlavorUsage[] | null
): QuotaFitRow[] {
  // Kueue can send null for an empty list, which a default parameter does not cover.
  const totals = new Map<string, number>();
  for (const podSet of requests ?? []) {
    for (const [resource, quantity] of Object.entries(podSet.resources || {})) {
      totals.set(resource, (totals.get(resource) || 0) + parseQuantity(quantity));
    }
  }

  return [...totals].flatMap(([resource, requested]) => {
    const group = (resourceGroups ?? []).find(item => item.coveredResources?.includes(resource));
    if (!group?.flavors?.length) {
      const fits = fitsIn(requested, 0);
      return [{ resource, requested, quota: 0, free: 0, fits, aboveQuota: !fits }];
    }

    return group.flavors.map(flavor => {
      const nominal = roundNominalQuota(
        resource,
        flavor.resources?.find(item => item.name === resource)?.nominalQuota
      );
      const reserved = parseQuantity(
        (reservation ?? [])
          .find(item => item.name === flavor.name)
          ?.resources?.find(item => item.name === resource)?.total ?? 0
      );
      const free = Math.max(nominal - reserved, 0);
      return {
        resource,
        flavor: flavor.name,
        requested,
        quota: nominal,
        free,
        fits: fitsIn(requested, free),
        aboveQuota: !fitsIn(requested, nominal),
      };
    });
  });
}
