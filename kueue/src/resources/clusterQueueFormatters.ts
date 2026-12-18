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

/** Kubernetes condition status values used by ClusterQueue status conditions. */
type ConditionStatus = 'True' | 'False' | 'Unknown';

/** Minimal condition shape needed to summarize ClusterQueue readiness. */
export interface ClusterQueueConditionLike {
  /** Condition type, for example Active. */
  type: string;
  /** Kubernetes condition status for the condition type. */
  status: ConditionStatus;
  /** Optional machine-readable reason reported by Kueue. */
  reason?: string;
  /** Optional human-readable status message reported by Kueue. */
  message?: string;
}

/** Resource quota entry within a ClusterQueue flavor. */
export interface ResourceQuotaLike {
  /** Resource name, for example cpu or memory. */
  name: string;
  /** Guaranteed quota configured for this resource. */
  nominalQuota: string | number;
  /** Optional amount that can be borrowed from the cohort. */
  borrowingLimit?: string | number;
  /** Optional amount that can be lent to the cohort. */
  lendingLimit?: string | number;
}

/** ResourceFlavor quota entry within a ClusterQueue resource group. */
export interface FlavorQuotasLike {
  /** Referenced ResourceFlavor name. */
  name: string;
  /** Resource quota values configured for this flavor. */
  resources?: ResourceQuotaLike[];
}

/** Resource group entry from spec.resourceGroups. */
export interface ResourceGroupLike {
  /** Resources covered by this group, such as cpu and memory. */
  coveredResources?: string[];
  /** ResourceFlavors available for the covered resources. */
  flavors?: FlavorQuotasLike[];
}

/** Flattened row rendered in resource group detail tables. */
export interface ResourceGroupRow {
  /** Display label for the resource group index from spec.resourceGroups. */
  group: string;
  /** Comma-separated resources covered by this group, such as cpu and memory. */
  coveredResources: string;
  /** ResourceFlavor name associated with this resource quota row. */
  flavor: string;
  /** Resource name within the flavor quota, for example cpu or memory. */
  resource: string;
  /** Nominal quota configured for the resource and flavor pair. */
  nominalQuota: string | number;
  /** Optional quota that can be borrowed. */
  borrowingLimit?: string | number;
  /** Optional quota that can be lent. */
  lendingLimit?: string | number;
}

/** Namespace selector used to decide where a ClusterQueue can admit workloads. */
export interface LabelSelectorLike {
  /** Exact label matches required by the selector. */
  matchLabels?: Record<string, string>;
  /** Set-based label requirements required by the selector. */
  matchExpressions?: Array<{
    /** Label key evaluated by the selector expression. */
    key: string;
    /** Kubernetes selector operator. */
    operator: 'In' | 'NotIn' | 'Exists' | 'DoesNotExist';
    /** Optional values used by In and NotIn operators. */
    values?: string[];
  }>;
}

/** Preemption policy configured for a ClusterQueue. */
export interface ClusterQueuePreemptionLike {
  /** Reclaim policy for workloads within the same cohort. */
  reclaimWithinCohort?: string;
  /** Borrowing preemption policy within the same cohort. */
  borrowWithinCohort?: {
    /** Borrowing policy name. */
    policy?: string;
    /** Optional priority threshold for borrowing preemption. */
    maxPriorityThreshold?: number;
  };
  /** Preemption policy for workloads within this ClusterQueue. */
  withinClusterQueue?: string;
}

/** Admission check strategy configured for a ClusterQueue. */
export interface AdmissionChecksStrategyLike {
  /** Admission checks and optional flavor scopes. */
  admissionChecks?: Array<{
    /** AdmissionCheck resource name. */
    name: string;
    /** ResourceFlavor names this check applies to; empty means all flavors. */
    onFlavors?: string[];
  }>;
}

/**
 * Combine both ways a ClusterQueue can name its admission checks into one strategy.
 * v1beta1 also has spec.admissionChecks, a plain list of names that applies to all
 * flavors; v1beta2 only has spec.admissionChecksStrategy.
 */
export function normalizeAdmissionChecksStrategy(
  strategy?: AdmissionChecksStrategyLike,
  legacyNames: string[] = []
): AdmissionChecksStrategyLike {
  return {
    admissionChecks: [...(strategy?.admissionChecks || []), ...legacyNames.map(name => ({ name }))],
  };
}

/** Flavor fungibility policy for borrowing and preemption decisions. */
export interface FlavorFungibilityLike {
  /** Policy for whether this ClusterQueue can borrow resources. */
  whenCanBorrow?: string;
  /** Policy for whether this ClusterQueue can preempt workloads. */
  whenCanPreempt?: string;
  /** Optional flavor preference policy. */
  preference?: string;
}

/** Status usage entry for a ResourceFlavor. */
export interface FlavorUsageLike {
  /** ResourceFlavor name reported by ClusterQueue status. */
  name: string;
  /** Resource usage values reported under this flavor. */
  resources?: Array<{
    /** Resource name, for example cpu or memory. */
    name: string;
    /** Total reserved or used quantity. */
    total?: string | number;
    /** Quantity currently borrowed from the cohort. */
    borrowed?: string | number;
  }>;
}

/** Fair sharing configuration for a ClusterQueue. */
export interface FairSharingLike {
  /** Optional queue weight used by Kueue fair sharing. */
  weight?: string | number;
}

/** Fair sharing status reported by Kueue. */
export interface FairSharingStatusLike {
  /** Current weighted share value reported in status. */
  weightedShare: number;
}

/** Concurrent admission migration policy configured for a ClusterQueue. */
export interface ConcurrentAdmissionPolicyLike {
  /** Optional migration settings for concurrent admission. */
  migration?: {
    /** Migration mode. */
    mode?: string;
    /** Optional constraints for migration behavior. */
    constraints?: {
      /** Last flavor name that is still acceptable during migration. */
      lastAcceptableFlavorName?: string;
    };
  };
}

/** Render the user-facing ClusterQueue status from its Active condition. */
export function renderClusterQueueStatus(activeCondition?: ClusterQueueConditionLike | null) {
  if (!activeCondition) {
    return 'Unknown';
  }

  if (activeCondition.status === 'True') {
    return 'Active';
  }

  if (activeCondition.status === 'False') {
    return 'Inactive';
  }

  return 'Unknown';
}

/** Return unique ResourceFlavor names referenced by ClusterQueue resource groups. */
export function getUniqueFlavorNames(resourceGroups?: ResourceGroupLike[] | null) {
  const names = (resourceGroups || []).flatMap(
    group => group.flavors?.map(flavor => flavor.name) || []
  );

  return Array.from(new Set(names)).filter(Boolean).sort();
}

/**
 * Render the nominal quota a ResourceFlavor gives a ClusterQueue, such as `cpu: 4, memory: 8Gi`.
 * Returns '-' when the flavor is listed without resources.
 */
export function renderFlavorNominalQuota(resourceGroups: ResourceGroupLike[], flavorName: string) {
  const quotas = resourceGroups
    .flatMap(group => group.flavors || [])
    .filter(flavor => flavor.name === flavorName)
    .flatMap(flavor => flavor.resources || [])
    .map(resource => `${resource.name}: ${resource.nominalQuota}`);

  return renderStringList(quotas);
}

/** Render a compact resource group and flavor count for ClusterQueue lists. */
export function renderResourceGroupsSummary(resourceGroups?: ResourceGroupLike[] | null) {
  const groups = resourceGroups || [];
  if (groups.length === 0) {
    return '-';
  }

  const flavorCount = groups.reduce((count, group) => count + (group.flavors?.length || 0), 0);
  const groupLabel = groups.length === 1 ? 'group' : 'groups';
  const flavorLabel = flavorCount === 1 ? 'flavor' : 'flavors';

  return `${groups.length} ${groupLabel}, ${flavorCount} ${flavorLabel}`;
}

/** Convert nested resource groups into table rows. */
export function getResourceGroupRows(
  resourceGroups?: ResourceGroupLike[] | null
): ResourceGroupRow[] {
  const groups = resourceGroups || [];
  return groups.flatMap((group, groupIndex): ResourceGroupRow[] => {
    const groupLabel = `Group ${groupIndex + 1}`;
    const coveredResources = group.coveredResources?.join(', ') || '-';

    if (!group.flavors?.length) {
      return [
        {
          group: groupLabel,
          coveredResources,
          flavor: '-',
          resource: '-',
          nominalQuota: '-',
        },
      ];
    }

    return group.flavors.flatMap((flavor): ResourceGroupRow[] => {
      if (!flavor.resources?.length) {
        return [
          {
            group: groupLabel,
            coveredResources,
            flavor: flavor.name,
            resource: '-',
            nominalQuota: '-',
          },
        ];
      }

      return flavor.resources.map(resource => ({
        group: groupLabel,
        coveredResources,
        flavor: flavor.name,
        resource: resource.name,
        nominalQuota: resource.nominalQuota,
        borrowingLimit: resource.borrowingLimit,
        lendingLimit: resource.lendingLimit,
      }));
    });
  });
}

/** Render a comma-separated list, falling back to '-' when empty. */
export function renderStringList(values?: string[] | null) {
  const list = values || [];
  return list.length > 0 ? list.join(', ') : '-';
}

/** Render a Kubernetes label selector as compact detail text. */
export function renderLabelSelector(selector?: LabelSelectorLike | null) {
  if (!selector) {
    return 'All namespaces';
  }

  const labels = Object.entries(selector.matchLabels || {}).map(
    ([key, value]) => `${key}=${value}`
  );
  const expressions = (selector.matchExpressions || []).map(expression => {
    const values = expression.values?.length ? ` (${expression.values.join(', ')})` : '';
    return `${expression.key} ${expression.operator}${values}`;
  });
  const parts = [...labels, ...expressions];

  return parts.length > 0 ? parts.join('; ') : 'All namespaces';
}

/** Render all resource groups and nested flavors as multiline detail text. */
export function renderResourceGroups(resourceGroups?: ResourceGroupLike[] | null) {
  const groups = resourceGroups || [];
  if (groups.length === 0) {
    return '-';
  }

  return groups
    .map((group, index) => {
      const resources = renderStringList(group.coveredResources || []);
      const flavors = (group.flavors || []).map(renderFlavorQuotas).join('; ') || '-';

      return `Group ${index + 1}: resources ${resources}; flavors ${flavors}`;
    })
    .join('\n');
}

/** Render one ResourceFlavor quota block for a resource group summary. */
function renderFlavorQuotas(flavor: FlavorQuotasLike) {
  const resources = (flavor.resources || []).map(renderResourceQuota).join(', ') || '-';

  return `${flavor.name} [${resources}]`;
}

/** Render one resource quota entry with nominal, borrow, and lend values. */
function renderResourceQuota(resource: ResourceQuotaLike) {
  const limits = [
    `nominal ${resource.nominalQuota}`,
    resource.borrowingLimit !== undefined ? `borrow ${resource.borrowingLimit}` : undefined,
    resource.lendingLimit !== undefined ? `lend ${resource.lendingLimit}` : undefined,
  ].filter(Boolean);

  return `${resource.name}: ${limits.join(', ')}`;
}

/** Render ClusterQueue conditions as multiline status text. */
export function renderConditions(conditions?: ClusterQueueConditionLike[] | null) {
  const list = conditions || [];
  if (list.length === 0) {
    return '-';
  }

  return list
    .map(condition => {
      const reason = condition.reason ? ` (${condition.reason})` : '';
      const message = condition.message ? `: ${condition.message}` : '';

      return `${condition.type}=${condition.status}${reason}${message}`;
    })
    .join('\n');
}

/** Render ClusterQueue preemption policies for the detail page. */
export function renderPreemption(preemption?: ClusterQueuePreemptionLike | null) {
  if (!preemption) {
    return '-';
  }

  const borrowWithinCohort = preemption.borrowWithinCohort
    ? [
        preemption.borrowWithinCohort.policy
          ? `policy ${preemption.borrowWithinCohort.policy}`
          : undefined,
        preemption.borrowWithinCohort.maxPriorityThreshold !== undefined
          ? `max priority ${preemption.borrowWithinCohort.maxPriorityThreshold}`
          : undefined,
      ]
        .filter(Boolean)
        .join(', ') || '-'
    : '-';

  return [
    `Reclaim within cohort: ${preemption.reclaimWithinCohort || '-'}`,
    `Borrow within cohort: ${borrowWithinCohort}`,
    `Within ClusterQueue: ${preemption.withinClusterQueue || '-'}`,
  ].join('; ');
}

/** Render admission checks and their flavor scopes for the detail page. */
export function renderAdmissionChecks(strategy?: AdmissionChecksStrategyLike | null) {
  const checks = strategy?.admissionChecks || [];

  if (checks.length === 0) {
    return '-';
  }

  return checks
    .map(check => {
      const flavors = check.onFlavors?.length ? check.onFlavors.join(', ') : 'all flavors';
      return `${check.name} (${flavors})`;
    })
    .join('; ');
}

/** Render ClusterQueue flavor fungibility settings for the detail page. */
export function renderFlavorFungibility(flavorFungibility?: FlavorFungibilityLike | null) {
  if (!flavorFungibility) {
    return '-';
  }

  return [
    flavorFungibility.whenCanBorrow
      ? `When can borrow: ${flavorFungibility.whenCanBorrow}`
      : undefined,
    flavorFungibility.whenCanPreempt
      ? `When can preempt: ${flavorFungibility.whenCanPreempt}`
      : undefined,
    flavorFungibility.preference ? `Preference: ${flavorFungibility.preference}` : undefined,
  ]
    .filter(Boolean)
    .join('; ');
}

/** Render ClusterQueue status usage or reservations grouped by flavor. */
export function renderFlavorUsage(flavorUsage?: FlavorUsageLike[] | null) {
  if (!flavorUsage?.length) {
    return '-';
  }

  return flavorUsage
    .map(flavor => {
      const resources = (flavor.resources || [])
        .map(resource => {
          const values = [
            resource.total !== undefined ? `total ${resource.total}` : undefined,
            resource.borrowed !== undefined ? `borrowed ${resource.borrowed}` : undefined,
          ].filter(Boolean);

          return `${resource.name}: ${values.join(', ') || '-'}`;
        })
        .join(', ');

      return `${flavor.name} [${resources || '-'}]`;
    })
    .join('; ');
}

/** Render ClusterQueue fair sharing configuration and status. */
export function renderFairSharing(
  fairSharing?: FairSharingLike | null,
  fairSharingStatus?: FairSharingStatusLike | null
) {
  const values = [
    fairSharing?.weight !== undefined ? `Weight: ${fairSharing.weight}` : undefined,
    fairSharingStatus?.weightedShare !== undefined
      ? `Weighted share: ${fairSharingStatus.weightedShare}`
      : undefined,
  ].filter(Boolean);

  return values.length > 0 ? values.join('; ') : '-';
}

/** Render ClusterQueue concurrent admission migration policy. */
export function renderConcurrentAdmissionPolicy(policy?: ConcurrentAdmissionPolicyLike | null) {
  if (!policy?.migration) {
    return '-';
  }

  const values = [
    policy.migration.mode ? `Mode: ${policy.migration.mode}` : undefined,
    policy.migration.constraints?.lastAcceptableFlavorName
      ? `Last acceptable flavor: ${policy.migration.constraints.lastAcceptableFlavorName}`
      : undefined,
  ].filter(Boolean);

  return values.length > 0 ? values.join('; ') : '-';
}

/** What each Active=False reason means, following Kueue's ClusterQueue inactiveReason. */
const INACTIVE_REASONS: Record<string, string> = {
  Terminating: 'The ClusterQueue is being deleted and will not admit new Workloads.',
  Stopped:
    'The ClusterQueue has a stopPolicy set, so Kueue does not admit new Workloads from it. With HoldAndDrain, admitted Workloads are evicted too.',
  FlavorNotFound: 'The ClusterQueue references a ResourceFlavor that does not exist.',
  AdmissionCheckNotFound: 'The ClusterQueue references an AdmissionCheck that does not exist.',
  AdmissionCheckInactive:
    'The ClusterQueue references an AdmissionCheck that is not active, usually because its controller is not running.',
  MultipleMultiKueueAdmissionChecks: 'A ClusterQueue can use only one MultiKueue AdmissionCheck.',
  MultiKueueAdmissionCheckAppliedPerFlavor:
    'A MultiKueue AdmissionCheck must apply to all flavors, so it cannot be limited with onFlavors.',
  MultiKueueWithProvisioningRequest:
    'MultiKueue and ProvisioningRequest AdmissionChecks cannot be used on the same ClusterQueue.',
  TopologyNotFound:
    'A ResourceFlavor uses Topology Aware Scheduling, but the Topology it names does not exist.',
};

/** What stops an inactive ClusterQueue from admitting Workloads. */
export interface ClusterQueueInactiveCauses {
  /** First reason Kueue reports on the Active condition. */
  reason?: string;
  /** Plain explanation of the reason, when it is known. */
  explanation?: string;
  /** Kueue's message, which lists every cause. */
  message?: string;
  /** Referenced ResourceFlavors that do not exist. */
  missingFlavors: string[];
  /** Referenced AdmissionChecks that do not exist. */
  missingAdmissionChecks: string[];
  /** Referenced AdmissionChecks whose Active condition is not True. */
  inactiveAdmissionChecks: string[];
}

/**
 * Explain an inactive ClusterQueue, or return null when it is active or not yet evaluated.
 * Kueue only reports the first cause as the reason, so missing and inactive references are
 * worked out from the spec against what exists. Pass undefined for a list that is not loaded.
 */
export function getClusterQueueInactiveCauses(
  activeCondition: ClusterQueueConditionLike | undefined,
  resourceGroups: ResourceGroupLike[],
  admissionChecksStrategy: AdmissionChecksStrategyLike | undefined,
  existingFlavors?: string[],
  existingAdmissionChecks?: { name: string; active: boolean }[]
): ClusterQueueInactiveCauses | null {
  if (activeCondition?.status !== 'False') {
    return null;
  }

  const checkNames = Array.from(
    new Set((admissionChecksStrategy?.admissionChecks || []).map(check => check.name))
  ).sort();
  const checks = new Map(existingAdmissionChecks?.map(check => [check.name, check.active]));

  return {
    reason: activeCondition.reason,
    // Own keys only, so reasons like "constructor" fall back to Kueue's message.
    explanation:
      activeCondition.reason &&
      Object.prototype.hasOwnProperty.call(INACTIVE_REASONS, activeCondition.reason)
        ? INACTIVE_REASONS[activeCondition.reason]
        : undefined,
    message: activeCondition.message,
    missingFlavors: existingFlavors
      ? getUniqueFlavorNames(resourceGroups).filter(name => !existingFlavors.includes(name))
      : [],
    missingAdmissionChecks: existingAdmissionChecks
      ? checkNames.filter(name => !checks.has(name))
      : [],
    inactiveAdmissionChecks: checkNames.filter(name => checks.get(name) === false),
  };
}
