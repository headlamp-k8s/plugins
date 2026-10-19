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

import { Icon } from '@iconify/react';
import { Activity } from '@kinvolk/headlamp-plugin/lib';
import {
  ConditionsSection,
  DetailsGrid,
  NameValueTable,
  SectionBox,
  SimpleTable,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { formatDuration, localeDate } from '@kinvolk/headlamp-plugin/lib/Utils';
import { Box, Step, StepLabel, Stepper, Tooltip, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ClusterQueue } from '../../resources/clusterQueue';
import { LocalQueue } from '../../resources/localQueue';
import {
  AdmissionCheckState,
  PodSet,
  PodSetAssignment,
  PodSetRequest,
  ReclaimablePod,
  Workload,
  WorkloadSchedulingStatsEviction,
} from '../../resources/workload';
import {
  findWorkloadCondition,
  formatQuantity,
  getQuotaFitRows,
  getWorkloadBlocker,
  getWorkloadTimeline,
  QuotaFitRow,
  renderPodSetRequests,
  renderQueuePosition,
  renderResourceList,
  renderStringMap,
  renderText,
  renderTopologyAssignment,
  WorkloadTimelineStep,
} from '../../resources/workloadFormatters';
import { getKueueActivityId } from '../../utils/kueueActivity';
import { usePendingWorkloads } from '../../utils/kueueVisibility';
import KueueAdminResourceAccess from '../common/KueueAdminResourceAccess';
import {
  renderAdmissionCheckLink,
  renderClusterQueueLink,
  renderLocalQueueLink,
  renderOwnerReferenceLinks,
} from '../common/KueueResourceLinks';

/** Row rendered for Workload spec.podSets. */
interface PodSetRow {
  /** PodSet name. */
  name: string;
  /** Requested pod count. */
  count: number | string;
  /** Minimum count for partial admission. */
  minCount: number | string;
  /** Container resource requests. */
  requests: string;
  /** Pod template labels. */
  labels: string;
  /** Pod template annotations. */
  annotations: string;
  /** Topology request summary. */
  topology: string;
}

/** Row rendered for Workload status.admission.podSetAssignments. */
interface AdmissionAssignmentRow {
  /** PodSet name. */
  name: string;
  /** Admitted pod count. */
  count: number | string;
  /** Assigned ResourceFlavors keyed by resource. */
  flavors: string;
  /** Admitted resource usage. */
  resourceUsage: string;
  /** Delayed topology request state. */
  delayedTopologyRequest: string;
  /** Topology domains the pod set was actually placed in. */
  topologyAssignment: string;
}

/** Row rendered for Workload status.admissionChecks. */
interface AdmissionCheckRow {
  /** AdmissionCheck name. */
  name: string;
  /** AdmissionCheck state. */
  state: string;
  /** Last state transition time. */
  lastTransitionTime: string;
  /** AdmissionCheck message. */
  message: string;
  /** Retry delay in seconds. */
  requeueAfterSeconds: number | string;
  /** Retry count. */
  retryCount: number | string;
}

/** Row rendered for status.reclaimablePods. */
interface ReclaimablePodRow {
  /** PodSet name. */
  name: string;
  /** Reclaimable pod count. */
  count: number;
}

/** Row rendered for status.resourceRequests. */
interface ResourceRequestRow {
  /** PodSet name. */
  name: string;
  /** Requested resources. */
  resources: string;
}

/** Row rendered for status.schedulingStats.evictions. */
interface EvictionRow {
  /** Eviction reason. */
  reason: string;
  /** Underlying eviction cause. */
  underlyingCause: string;
  /** Eviction count. */
  count: number;
}

/** Convert Workload podSets into table rows. */
function getPodSetRows(podSets: PodSet[]): PodSetRow[] {
  return podSets.map(podSet => ({
    name: podSet.name || 'main',
    count: podSet.count ?? 1,
    minCount: podSet.minCount ?? '-',
    requests: renderPodSetRequests(podSet),
    labels: renderStringMap(podSet.template?.metadata?.labels),
    annotations: renderStringMap(podSet.template?.metadata?.annotations),
    topology: renderPodSetTopologyRequest(podSet),
  }));
}

/** Convert admission assignments into table rows. */
function getAdmissionAssignmentRows(
  assignments?: PodSetAssignment[] | null
): AdmissionAssignmentRow[] {
  return (assignments ?? []).map(assignment => ({
    name: assignment.name || 'main',
    count: assignment.count ?? '-',
    flavors: renderResourceList(assignment.flavors),
    resourceUsage: renderResourceList(assignment.resourceUsage),
    delayedTopologyRequest: renderText(assignment.delayedTopologyRequest),
    topologyAssignment: renderTopologyAssignment(assignment.topologyAssignment),
  }));
}

/** Convert admission checks into table rows. */
function getAdmissionCheckRows(
  admissionChecks?: AdmissionCheckState[] | null
): AdmissionCheckRow[] {
  return (admissionChecks ?? []).map(admissionCheck => ({
    name: admissionCheck.name,
    state: renderText(admissionCheck.state),
    lastTransitionTime: renderText(admissionCheck.lastTransitionTime),
    message: renderText(admissionCheck.message),
    requeueAfterSeconds: admissionCheck.requeueAfterSeconds ?? '-',
    retryCount: admissionCheck.retryCount ?? '-',
  }));
}

/** Convert reclaimable pods into table rows. */
function getReclaimablePodRows(reclaimablePods?: ReclaimablePod[] | null): ReclaimablePodRow[] {
  return (reclaimablePods ?? []).map(reclaimablePod => ({
    name: reclaimablePod.name,
    count: reclaimablePod.count,
  }));
}

/** Convert resource request status entries into table rows. */
function getResourceRequestRows(resourceRequests?: PodSetRequest[] | null): ResourceRequestRow[] {
  return (resourceRequests ?? []).map(request => ({
    name: request.name,
    resources: renderResourceList(request.resources),
  }));
}

/** Convert scheduling eviction stats into table rows. */
function getEvictionRows(evictions?: WorkloadSchedulingStatsEviction[] | null): EvictionRow[] {
  return (evictions ?? []).map(eviction => ({
    reason: eviction.reason,
    underlyingCause: renderText(eviction.underlyingCause),
    count: eviction.count,
  }));
}

/** Render a pod set topology request without dumping raw nested objects. */
function renderPodSetTopologyRequest(podSet: PodSet) {
  const request = podSet.topologyRequest;

  if (!request) {
    return '-';
  }

  const values = [
    request.required ? `Required: ${request.required}` : undefined,
    request.preferred ? `Preferred: ${request.preferred}` : undefined,
    request.unconstrained !== undefined ? `Unconstrained: ${request.unconstrained}` : undefined,
  ].filter(Boolean);

  return values.length > 0 ? values.join('; ') : '-';
}

/** Build the extra detail section for spec.podSets. */
function getPodSetsSection(workload: Workload) {
  const rows = getPodSetRows(workload.podSets);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'pod-sets',
    section: (
      <SectionBox title="Pod Sets">
        <SimpleTable
          data={rows}
          columns={[
            {
              label: 'Name',
              getter: (row: PodSetRow) => row.name,
            },
            {
              label: 'Count',
              getter: (row: PodSetRow) => row.count,
            },
            {
              label: 'Min Count',
              getter: (row: PodSetRow) => row.minCount,
            },
            {
              label: 'Requests',
              getter: (row: PodSetRow) => row.requests,
            },
            {
              label: 'Labels',
              getter: (row: PodSetRow) => row.labels,
            },
            {
              label: 'Annotations',
              getter: (row: PodSetRow) => row.annotations,
            },
            {
              label: 'Topology',
              getter: (row: PodSetRow) => row.topology,
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Build the extra detail section for status.admission pod set assignments. */
function getAdmissionSection(workload: Workload) {
  const rows = getAdmissionAssignmentRows(workload.admission?.podSetAssignments);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'admission',
    section: (
      <SectionBox title="Admission">
        <SimpleTable
          data={rows}
          columns={[
            {
              label: 'Pod Set',
              getter: (row: AdmissionAssignmentRow) => row.name,
            },
            {
              label: 'Count',
              getter: (row: AdmissionAssignmentRow) => row.count,
            },
            {
              label: 'ResourceFlavors',
              getter: (row: AdmissionAssignmentRow) => row.flavors,
            },
            {
              label: 'Resource Usage',
              getter: (row: AdmissionAssignmentRow) => row.resourceUsage,
            },
            {
              label: 'Delayed Topology',
              getter: (row: AdmissionAssignmentRow) => row.delayedTopologyRequest,
            },
            {
              label: 'Topology Assignment',
              getter: (row: AdmissionAssignmentRow) => row.topologyAssignment,
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Build the extra detail section for status.admissionChecks. */
function getAdmissionChecksSection(workload: Workload) {
  const rows = getAdmissionCheckRows(workload.status.admissionChecks);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'admission-checks',
    section: (
      <SectionBox title="Admission Checks">
        <SimpleTable
          data={rows}
          columns={[
            {
              label: 'Name',
              getter: (row: AdmissionCheckRow) =>
                renderAdmissionCheckLink(row.name, workload.cluster),
            },
            {
              label: 'State',
              getter: (row: AdmissionCheckRow) => row.state,
            },
            {
              label: 'Last Transition',
              getter: (row: AdmissionCheckRow) => row.lastTransitionTime,
            },
            {
              label: 'Message',
              getter: (row: AdmissionCheckRow) => row.message,
            },
            {
              label: 'Requeue After Seconds',
              getter: (row: AdmissionCheckRow) => row.requeueAfterSeconds,
            },
            {
              label: 'Retry Count',
              getter: (row: AdmissionCheckRow) => row.retryCount,
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Build the extra detail section for status.reclaimablePods. */
function getReclaimablePodsSection(workload: Workload) {
  const rows = getReclaimablePodRows(workload.reclaimablePods);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'reclaimable-pods',
    section: (
      <SectionBox title="Reclaimable Pods">
        <SimpleTable
          data={rows}
          columns={[
            {
              label: 'Pod Set',
              getter: (row: ReclaimablePodRow) => row.name,
            },
            {
              label: 'Count',
              getter: (row: ReclaimablePodRow) => row.count,
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Build the extra detail section for status.resourceRequests. */
function getResourceRequestsSection(workload: Workload) {
  const rows = getResourceRequestRows(workload.status.resourceRequests);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'resource-requests',
    section: (
      <SectionBox title="Resource Requests">
        <SimpleTable
          data={rows}
          columns={[
            {
              label: 'Pod Set',
              getter: (row: ResourceRequestRow) => row.name,
            },
            {
              label: 'Resources',
              getter: (row: ResourceRequestRow) => row.resources,
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Build the extra detail section for status.schedulingStats.evictions. */
function getSchedulingStatsSection(workload: Workload) {
  const rows = getEvictionRows(workload.status.schedulingStats?.evictions);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: 'scheduling-stats',
    section: (
      <SectionBox title="Scheduling Stats">
        <SimpleTable
          data={rows}
          columns={[
            {
              label: 'Reason',
              getter: (row: EvictionRow) => row.reason,
            },
            {
              label: 'Underlying Cause',
              getter: (row: EvictionRow) => row.underlyingCause,
            },
            {
              label: 'Count',
              getter: (row: EvictionRow) => row.count,
            },
          ]}
        />
      </SectionBox>
    ),
  };
}

/** Caption under a lifecycle step: when it was reached and how long after the step before. */
function renderTimelineCaption(step: WorkloadTimelineStep) {
  const duration = step.durationMs !== undefined ? formatDuration(step.durationMs) : undefined;

  switch (step.state) {
    case 'done':
    case 'failed':
      return [
        step.time && localeDate(step.time),
        step.durationMs === 0 && `Same time as ${step.durationFrom}`,
        !!step.durationMs && `${duration} after ${step.durationFrom}`,
        step.state === 'failed' && step.reason,
      ]
        .filter(Boolean)
        .join('\n');
    case 'current':
      return [
        duration ? `Waiting ${duration} since ${step.durationFrom}` : 'Waiting',
        step.reason && `Reason: ${step.reason}`,
      ]
        .filter(Boolean)
        .join('\n');
    case 'deactivated':
      return 'Paused: Workload is deactivated';
    case 'skipped':
      return 'Not reached';
    case 'untracked':
      return 'Not reported by Kueue';
    default:
      return '';
  }
}

/** Current time in milliseconds, advanced every second while `ticking` is set. */
function useNow(ticking: boolean) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!ticking) {
      return;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);

  return now;
}

/** Draw the Workload's lifecycle from its conditions. */
function WorkloadLifecycle({ workload }: { workload: Workload }) {
  // A pending Workload can go a long time without watch updates, so the wait keeps counting.
  const ticking = findWorkloadCondition(workload.conditions, 'Finished')?.status !== 'True';
  const now = useNow(ticking);
  const { steps, eviction } = getWorkloadTimeline(
    workload.metadata.creationTimestamp,
    workload.conditions,
    workload.spec.active,
    now
  );
  const activeStep = steps.findIndex(step => step.state === 'current');

  return (
    <SectionBox title="Lifecycle">
      <Stepper activeStep={activeStep === -1 ? steps.length : activeStep} alternativeLabel>
        {steps.map(step => (
          <Step
            key={step.label}
            completed={step.state === 'done' || step.state === 'failed'}
            disabled={['skipped', 'untracked', 'pending'].includes(step.state)}
          >
            <Tooltip title={step.message || ''}>
              <StepLabel
                error={step.state === 'failed'}
                optional={
                  <Typography variant="caption" sx={{ whiteSpace: 'pre-line' }}>
                    {renderTimelineCaption(step)}
                  </Typography>
                }
              >
                {step.label}
              </StepLabel>
            </Tooltip>
          </Step>
        ))}
      </Stepper>
      {eviction && (
        <Box sx={{ mt: 2, display: 'flex', gap: 1, alignItems: 'baseline' }}>
          <StatusLabel status="warning">Evicted</StatusLabel>
          <Typography variant="body2">
            {[
              eviction.lastTransitionTime && localeDate(eviction.lastTransitionTime),
              eviction.reason,
              eviction.message,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Typography>
        </Box>
      )}
    </SectionBox>
  );
}

/** Build the section that draws the Workload's lifecycle. */
function getTimelineSection(workload: Workload) {
  return { id: 'lifecycle', section: <WorkloadLifecycle workload={workload} /> };
}

/**
 * Ask Kueue's visibility API where a pending Workload sits in its queues. The list is
 * reread periodically, so the position follows Workloads ahead of it being admitted or deleted.
 * Returns null when the API is not served, access is denied, or the Workload is not listed.
 */
function useQueuePosition(workload: Workload, enabled: boolean) {
  const { name, namespace } = workload.metadata;
  const queueName = workload.queueName;
  const items = usePendingWorkloads(
    enabled && queueName && namespace
      ? `namespaces/${namespace}/localqueues/${queueName}/pendingworkloads`
      : null,
    // The Job panel can show a Workload from another cluster than the current one.
    workload.cluster
  );

  return items && renderQueuePosition(items, name, namespace);
}

/** Blocker rows plus the Workload's queue position, which needs a request of its own. */
function WorkloadBlockerTable(props: {
  workload: Workload;
  inQueue: boolean;
  rows: { name: string; value: React.ReactNode; hide?: boolean }[];
}) {
  const { workload, inQueue, rows } = props;
  const position = useQueuePosition(workload, inQueue);
  const [stage, ...rest] = rows;

  return (
    <NameValueTable
      rows={[stage, { name: 'Queue position', value: position, hide: !position }, ...rest]}
    />
  );
}

/**
 * What a Workload waiting for quota asks for, against what its ClusterQueue has left per
 * flavor. Renders nothing until the LocalQueue and ClusterQueue are found, or when Kueue
 * has not filled in the requests.
 */
function QuotaFitTable(props: { workload: Workload }) {
  const { workload } = props;
  const cluster = workload.cluster;
  const [localQueues] = LocalQueue.useList({ namespace: workload.metadata.namespace, cluster });
  const [clusterQueues] = ClusterQueue.useList({ cluster });
  const clusterQueueName = localQueues?.find(
    queue => queue.metadata.name === workload.queueName
  )?.clusterQueueName;
  const clusterQueue = clusterQueues?.find(queue => queue.metadata.name === clusterQueueName);

  if (!clusterQueue) {
    return null;
  }

  const rows = getQuotaFitRows(
    workload.status.resourceRequests,
    clusterQueue.resourceGroups,
    clusterQueue.status.flavorsReservation
  );
  if (!rows.length) {
    return null;
  }

  return (
    <Box mt={2}>
      <Typography variant="subtitle2">
        Requests against free quota in ClusterQueue{' '}
        {renderClusterQueueLink(clusterQueue.metadata.name, cluster)}
      </Typography>
      <SimpleTable
        data={rows}
        columns={[
          { label: 'Resource', getter: (row: QuotaFitRow) => row.resource },
          {
            label: 'Flavor',
            getter: (row: QuotaFitRow) => row.flavor ?? 'Not covered by this ClusterQueue',
          },
          {
            label: 'Requested',
            getter: (row: QuotaFitRow) => formatQuantity(row.resource, row.requested),
          },
          {
            label: 'Quota',
            getter: (row: QuotaFitRow) =>
              row.flavor ? formatQuantity(row.resource, row.quota) : '-',
          },
          { label: 'Free', getter: (row: QuotaFitRow) => formatQuantity(row.resource, row.free) },
          {
            label: 'Fits',
            // SimpleTable cells hide overflow and the labels do not wrap, so a 1fr column
            // clips the longer "Short by" label. Size this column to its label instead.
            gridTemplate: 'max-content',
            getter: (row: QuotaFitRow) =>
              row.fits ? (
                <StatusLabel status="success">Yes</StatusLabel>
              ) : !row.flavor ? (
                <StatusLabel status="error">No</StatusLabel>
              ) : row.aboveQuota ? (
                // Freeing quota cannot help here, so say the request is above quota too.
                <StatusLabel status="error">
                  Short by {formatQuantity(row.resource, row.requested - row.free)} (more than the{' '}
                  {formatQuantity(row.resource, row.quota)} quota)
                </StatusLabel>
              ) : (
                <StatusLabel status="warning">
                  Short by {formatQuantity(row.resource, row.requested - row.free)}
                </StatusLabel>
              ),
          },
        ]}
      />
      <Typography variant="body2" color="text.secondary">
        Free is the nominal quota minus what is reserved. Quota the ClusterQueue can borrow from its
        cohort is not counted.
      </Typography>
    </Box>
  );
}

/** Build the section explaining what is stopping the Workload from being admitted. */
export function getBlockerSection(
  workload: Workload,
  title = 'Why is this Workload not admitted?'
) {
  const blocker = getWorkloadBlocker(
    workload.conditions,
    workload.status.admissionChecks,
    workload.status.requeueState,
    workload.spec.active,
    workload.status.admission
  );

  if (!blocker) {
    return null;
  }

  const rows = [
    {
      name: 'Stage',
      value: (
        <StatusLabel status={blocker.stage === 'Evicted' ? 'error' : 'warning'}>
          {blocker.stage}
        </StatusLabel>
      ),
    },
    { name: 'Reason', value: blocker.reason, hide: !blocker.reason },
    { name: 'What it means', value: blocker.explanation, hide: !blocker.explanation },
    { name: 'Kueue message', value: blocker.message, hide: !blocker.message },
    {
      name: 'Blocking admission checks',
      value: blocker.pendingAdmissionChecks.map(check => (
        <div key={check.name}>
          {renderAdmissionCheckLink(check.name, workload.cluster)}: {check.state || 'Pending'}
          {check.message ? ` (${check.message})` : ''}
        </div>
      )),
      hide: blocker.pendingAdmissionChecks.length === 0,
    },
    {
      name: 'Next retry',
      // DateLabel is relative-only and renders future times as <invalid>.
      value: blocker.requeueAt && new Date(blocker.requeueAt).toLocaleString(),
      hide: !blocker.requeueAt,
    },
  ];

  return {
    id: 'blocker',
    section: (
      <SectionBox title={title}>
        <WorkloadBlockerTable
          workload={workload}
          // Only Workloads still waiting for quota are listed by the visibility API.
          inQueue={blocker.stage === 'Not evaluated' || blocker.stage === 'Waiting for quota'}
          rows={rows}
        />
        {blocker.stage === 'Waiting for quota' && <QuotaFitTable workload={workload} />}
      </SectionBox>
    ),
  };
}

/** Build the standard Headlamp conditions section for Workload status. */
function getConditionsSection(workload: Workload) {
  if (!workload.conditions.length) {
    return null;
  }

  return {
    id: 'conditions',
    section: <ConditionsSection resource={workload.jsonData} />,
  };
}

/** Open a Workload's details in a side panel instead of navigating away. */
export function openWorkloadActivity(namespace: string, name: string, cluster?: string) {
  Activity.launch({
    id: getKueueActivityId('workload', cluster, namespace, name),
    location: 'split-right',
    icon: <Icon icon="mdi:briefcase-outline" />,
    title: `${namespace}/${name}`,
    cluster,
    content: <WorkloadDetail namespace={namespace} name={name} cluster={cluster} />,
  });
}

export default function WorkloadDetail(props: {
  namespace?: string;
  name?: string;
  cluster?: string;
}) {
  const params = useParams<{ namespace: string; name: string }>();
  const { namespace = params.namespace, name = params.name, cluster } = props;

  return (
    <KueueAdminResourceAccess
      resourceClass={Workload}
      resourceLabel="Workloads"
      verb="get"
      namespace={namespace}
      cluster={cluster}
      accessDescription="Kueue Workloads are namespaced user workload resources."
    >
      <DetailsGrid
        resourceType={Workload}
        name={name}
        namespace={namespace}
        cluster={cluster}
        withEvents
        extraInfo={workload =>
          workload
            ? [
                {
                  name: 'Queue',
                  value: renderLocalQueueLink(
                    workload.queueName,
                    workload.metadata.namespace,
                    workload.cluster
                  ),
                },
                {
                  name: 'Priority',
                  value: workload.priorityDisplay,
                },
                {
                  name: 'Priority Class',
                  value: workload.priorityClassDisplay,
                },
                {
                  name: 'Active',
                  value: workload.activeDisplay,
                },
                {
                  name: 'Owner References',
                  value: renderOwnerReferenceLinks(
                    workload.metadata.ownerReferences,
                    workload.metadata.namespace,
                    workload.cluster
                  ),
                },
                {
                  name: 'Pod Sets',
                  value: workload.podSetsDisplay,
                },
                {
                  name: 'Admitted',
                  value: workload.admittedDisplay,
                },
                {
                  name: 'Finished',
                  value: workload.finishedDisplay,
                },
                {
                  name: 'Status',
                  value: workload.statusDisplay,
                },
                {
                  name: 'Admission',
                  value: workload.admissionDisplay,
                },
                {
                  name: 'Assigned ClusterQueue',
                  value: renderClusterQueueLink(workload.admissionClusterQueue, workload.cluster),
                },
                {
                  name: 'Assigned ResourceFlavors',
                  value: workload.admissionFlavorsDisplay,
                },
                {
                  name: 'Reclaimable Pods',
                  value: workload.reclaimablePodsDisplay,
                },
                {
                  name: 'Requeue State',
                  value: workload.requeueStateDisplay,
                },
                {
                  name: 'Maximum Execution Time Seconds',
                  value: workload.maximumExecutionTimeSecondsDisplay,
                },
                {
                  name: 'Accumulated Past Execution Time Seconds',
                  value: workload.accumulatedPastExecutionTimeSecondsDisplay,
                },
                {
                  name: 'Assigned Cluster',
                  value: workload.clusterNameDisplay,
                },
                {
                  name: 'Nominated Clusters',
                  value: workload.nominatedClusterNamesDisplay,
                },
              ]
            : []
        }
        extraSections={workload =>
          workload
            ? [
                getTimelineSection(workload),
                getBlockerSection(workload),
                getConditionsSection(workload),
                getPodSetsSection(workload),
                getAdmissionSection(workload),
                getAdmissionChecksSection(workload),
                getReclaimablePodsSection(workload),
                getResourceRequestsSection(workload),
                getSchedulingStatsSection(workload),
              ].filter(Boolean)
            : []
        }
      />
    </KueueAdminResourceAccess>
  );
}
