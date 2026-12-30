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

import type { KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';

/** A trait attached to a component in the Application spec. */
export interface ApplicationTrait {
  /** The TraitDefinition name, such as "scaler" or "gateway". */
  type: string;
}

/**
 * A component in the Application spec.
 *
 * @see https://kubevela.io/docs/getting-started/core-concept
 */
export interface ApplicationComponent {
  /** Component name, unique in the Application. */
  name: string;
  /** The ComponentDefinition name, such as "webservice". */
  type: string;
  /** Traits attached to the component. */
  traits?: ApplicationTrait[];
}

/** Health of one trait, as reported in `status.services[].traits`. */
export interface TraitStatus {
  /** The TraitDefinition name. */
  type: string;
  /** Whether the trait's health check passed. */
  healthy: boolean;
  /** Whether the trait is still waiting to be applied. */
  pending?: boolean;
  /** Message from the trait's status, if any. */
  message?: string;
}

/**
 * Health of one deployed component, as reported in `status.services`.
 * A component deployed to several clusters has one entry per cluster.
 */
export interface ServiceStatus {
  /** The component name. */
  name: string;
  /** Namespace the component was deployed to. */
  namespace?: string;
  /** Cluster the component was deployed to; empty for the local cluster. */
  cluster?: string;
  /** Whether the component's health check passed. */
  healthy: boolean;
  /** Message from the component's status, if any. */
  message?: string;
  /** Health of the component's traits. */
  traits?: TraitStatus[];
}

/**
 * Status of one workflow step or sub-step.
 *
 * @see https://kubevela.io/docs/end-user/workflow/overview
 */
export interface StepStatus {
  /** Step ID assigned by KubeVela. */
  id: string;
  /** Step name from the workflow spec. */
  name?: string;
  /** The WorkflowStepDefinition name, such as "deploy" or "suspend". */
  type?: string;
  /** Step phase, such as "succeeded", "failed", "running" or "skipped". */
  phase?: string;
  /** Message from the step, if any. */
  message?: string;
  /** Machine-readable reason for the phase, if any. */
  reason?: string;
  /** When the step first ran (RFC 3339). */
  firstExecuteTime?: string | null;
  /** When the step last ran (RFC 3339). */
  lastExecuteTime?: string | null;
}

/** Status of a top-level workflow step, with the sub-steps of a step group. */
export interface WorkflowStepStatus extends StepStatus {
  /** Status of the group's sub-steps. */
  subSteps?: StepStatus[];
}

/**
 * A Kubernetes resource KubeVela applied for the Application, from
 * `status.appliedResources`.
 */
export interface AppliedResource {
  /** Cluster the resource is in; empty for the local cluster. */
  cluster?: string;
  /** What created the resource, such as "workflow". */
  creator?: string;
  /** The resource's apiVersion. */
  apiVersion?: string;
  /** The resource's kind. */
  kind?: string;
  /** The resource's name. */
  name?: string;
  /** The resource's namespace; empty for cluster-scoped resources. */
  namespace?: string;
}

/** A workflow step in the Application spec. */
export interface SpecStep {
  /** Step name. */
  name?: string;
  /** The WorkflowStepDefinition name. */
  type: string;
  /** Set when a step group runs its sub-steps once per item. */
  forEach?: object;
  /** Sub-steps of a step group. */
  subSteps?: SpecStep[];
}

/**
 * The Application resource as returned by the API.
 *
 * @see https://github.com/kubevela/kubevela/blob/master/apis/core.oam.dev/v1beta1/application_types.go
 */
export interface KubeVelaApplication extends KubeObjectInterface {
  spec: {
    /** Components to deploy. */
    components?: ApplicationComponent[];
    /** Policies, such as topology or override. */
    policies?: { name?: string; type: string }[];
    /** The workflow: inline steps, or a reference to a Workflow resource. */
    workflow?: { ref?: string; steps?: SpecStep[] };
  };
  status?: {
    /** Application phase, such as "running" or "workflowFailed". */
    status?: string;
    /** Status conditions. */
    conditions?: { type: string; status: string; reason?: string; message?: string }[];
    /** Health of each deployed component. */
    services?: ServiceStatus[];
    /** The current workflow run. */
    workflow?: {
      mode?: string;
      status?: string;
      message?: string;
      suspend?: boolean;
      finished?: boolean;
      steps?: WorkflowStepStatus[];
    };
    /** The newest ApplicationRevision. */
    latestRevision?: { name: string; revision: number };
    /** Resources KubeVela applied for the Application. */
    appliedResources?: AppliedResource[];
  };
}

/** A row of the Components table: one component in one cluster. */
export interface ComponentRow {
  /** Component name. */
  name: string;
  /** The ComponentDefinition name. */
  type: string;
  /** Cluster name, "local" for the local cluster, or empty if not deployed yet. */
  cluster: string;
  /** Namespace the component runs in. */
  namespace: string;
  /** Health, or undefined if KubeVela has not reported it yet. */
  healthy?: boolean;
  /** Status message, or an empty string. */
  message: string;
  /** The component's traits. */
  traits: TraitRow[];
}

/** A trait shown in a Components table row. */
export interface TraitRow {
  /** The TraitDefinition name. */
  type: string;
  /** Health, or undefined if not reported. */
  healthy?: boolean;
  /** Status message, if any. */
  message?: string;
}

/** A row of the Workflow table. */
export interface StepRow extends StepStatus {
  /** Whether the row is a sub-step of a step group. */
  isSubStep: boolean;
}

/** Status label color; an empty string shows a neutral label. */
export type StatusLevel = 'success' | 'warning' | 'error' | '';

/** Label colors for Application phases; other phases are shown as warnings. */
const APPLICATION_PHASE_LEVELS: Record<string, StatusLevel> = {
  running: 'success',
  unhealthy: 'error',
  workflowFailed: 'error',
  workflowTerminated: 'error',
};

/** Label colors for step phases; other phases are shown as warnings. */
const STEP_PHASE_LEVELS: Record<string, StatusLevel> = {
  succeeded: 'success',
  failed: 'error',
  skipped: '',
  pending: '',
};

/**
 * Returns the label color for an Application phase.
 *
 * @param phase - The phase from `status.status`.
 * @returns "success" for running, "error" for unhealthy and failed or
 *   terminated workflows, "warning" for other phases, and an empty string
 *   when there is no phase.
 */
export function getApplicationPhaseLevel(phase?: string): StatusLevel {
  return phase ? APPLICATION_PHASE_LEVELS[phase] ?? 'warning' : '';
}

/**
 * Returns the label color for a workflow step phase.
 *
 * @param phase - The step phase.
 * @returns "success" for succeeded, "error" for failed, neutral for skipped
 *   and pending, and "warning" for other phases such as running.
 */
export function getStepPhaseLevel(phase?: string): StatusLevel {
  return phase ? STEP_PHASE_LEVELS[phase] ?? 'warning' : '';
}

/**
 * Builds the Components table rows of an Application. A component gets one
 * row per cluster it was deployed to, with health from `status.services`;
 * a component that has not been deployed yet gets one row with the traits
 * from its spec.
 *
 * @param app - The Application.
 * @returns The rows, in the order of the spec's components.
 */
export function getComponentRows(app: KubeVelaApplication): ComponentRow[] {
  const components = app.spec?.components ?? [];
  const services = app.status?.services ?? [];
  const namespace = app.metadata.namespace ?? '';

  return components.flatMap(component => {
    const deployed = services.filter(service => service.name === component.name);
    const specTraits = component.traits ?? [];

    if (deployed.length === 0) {
      return [
        {
          name: component.name,
          type: component.type,
          cluster: '',
          namespace,
          message: '',
          traits: specTraits.map(trait => ({ type: trait.type })),
        },
      ];
    }

    return deployed.map(service => ({
      name: component.name,
      type: component.type,
      cluster: service.cluster || 'local',
      namespace: service.namespace || namespace,
      healthy: service.healthy,
      message: service.message ?? '',
      traits: (service.traits ?? specTraits).map(trait => ({
        type: trait.type,
        healthy: 'healthy' in trait ? (trait as TraitStatus).healthy : undefined,
        message: 'message' in trait ? (trait as TraitStatus).message : undefined,
      })),
    }));
  });
}

/**
 * Adds the spec steps that have not run yet, as "pending", after the steps
 * KubeVela has reported.
 *
 * @param specSteps - Steps from the workflow spec.
 * @param reported - Steps from the workflow status.
 * @returns The reported steps followed by the pending ones.
 */
function addPendingSteps(specSteps: SpecStep[], reported: WorkflowStepStatus[]) {
  const reportedNames = new Set(reported.map(step => step.name));
  const notStarted = specSteps
    .filter(step => step.name && !reportedNames.has(step.name))
    .map(step => ({ id: `spec-${step.name}`, name: step.name, type: step.type, phase: 'pending' }));
  return [...reported, ...notStarted] as WorkflowStepStatus[];
}

/**
 * Builds the Workflow table rows of an Application: each step, followed by
 * its sub-steps, including steps that have not run yet.
 *
 * @param app - The Application.
 * @returns The rows in run order.
 */
export function getStepRows(app: KubeVelaApplication): StepRow[] {
  const specSteps = app.spec?.workflow?.steps ?? [];
  const steps = addPendingSteps(specSteps, app.status?.workflow?.steps ?? []);

  return steps.flatMap(({ subSteps, ...step }) => {
    const specStep = specSteps.find(({ name }) => name === step.name);
    // A forEach group reports its sub-steps under per-item names, so the spec names never match.
    const specSubSteps = specStep?.forEach ? [] : specStep?.subSteps ?? [];
    return [
      { ...step, isSubStep: false },
      ...addPendingSteps(specSubSteps, subSteps ?? []).map(subStep => ({
        ...subStep,
        isSubStep: true,
      })),
    ];
  });
}

/**
 * Summarizes component health for the Applications list.
 *
 * @param app - The Application.
 * @returns "healthy/total" over the Components table rows, or "-" when the
 *   Application has no components.
 */
export function getHealthSummary(app: KubeVelaApplication): string {
  const rows = getComponentRows(app);
  if (rows.length === 0) {
    return '-';
  }
  return `${rows.filter(row => row.healthy).length}/${rows.length}`;
}

/**
 * Formats how long a workflow step ran, such as "1m 5s".
 *
 * @param step - The step status.
 * @returns The duration, or "-" for a suspended step or when the times are
 *   missing or invalid.
 */
export function getStepDuration(step: StepStatus): string {
  if (step.phase === 'suspending' || !step.firstExecuteTime || !step.lastExecuteTime) {
    return '-';
  }
  const ms = Date.parse(step.lastExecuteTime) - Date.parse(step.firstExecuteTime);
  if (Number.isNaN(ms) || ms < 0) {
    return '-';
  }
  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    hours && `${hours}h`,
    minutes && `${minutes}m`,
    (seconds || totalSeconds === 0) && `${seconds}s`,
  ]
    .filter(Boolean)
    .join(' ');
}
