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

export interface ApplicationTrait {
  type: string;
}

export interface ApplicationComponent {
  name: string;
  type: string;
  traits?: ApplicationTrait[];
}

export interface TraitStatus {
  type: string;
  healthy: boolean;
  pending?: boolean;
  message?: string;
}

export interface ServiceStatus {
  name: string;
  namespace?: string;
  cluster?: string;
  healthy: boolean;
  message?: string;
  traits?: TraitStatus[];
}

export interface StepStatus {
  id: string;
  name?: string;
  type?: string;
  phase?: string;
  message?: string;
  reason?: string;
  firstExecuteTime?: string | null;
  lastExecuteTime?: string | null;
}

export interface WorkflowStepStatus extends StepStatus {
  subSteps?: StepStatus[];
}

export interface AppliedResource {
  cluster?: string;
  creator?: string;
  apiVersion?: string;
  kind?: string;
  name?: string;
  namespace?: string;
}

export interface SpecStep {
  name?: string;
  type: string;
  forEach?: object;
  subSteps?: SpecStep[];
}

export interface KubeVelaApplication extends KubeObjectInterface {
  spec: {
    components?: ApplicationComponent[];
    policies?: { name?: string; type: string }[];
    workflow?: { ref?: string; steps?: SpecStep[] };
  };
  status?: {
    status?: string;
    conditions?: { type: string; status: string; reason?: string; message?: string }[];
    services?: ServiceStatus[];
    workflow?: {
      mode?: string;
      status?: string;
      message?: string;
      suspend?: boolean;
      finished?: boolean;
      steps?: WorkflowStepStatus[];
    };
    latestRevision?: { name: string; revision: number };
    appliedResources?: AppliedResource[];
  };
}

export interface ComponentRow {
  name: string;
  type: string;
  cluster: string;
  namespace: string;
  healthy?: boolean;
  message: string;
  traits: TraitRow[];
}

export interface TraitRow {
  type: string;
  healthy?: boolean;
  message?: string;
}

export interface StepRow extends StepStatus {
  isSubStep: boolean;
}

export type StatusLevel = 'success' | 'warning' | 'error' | '';

const APPLICATION_PHASE_LEVELS: Record<string, StatusLevel> = {
  running: 'success',
  unhealthy: 'error',
  workflowFailed: 'error',
  workflowTerminated: 'error',
};

const STEP_PHASE_LEVELS: Record<string, StatusLevel> = {
  succeeded: 'success',
  failed: 'error',
  skipped: '',
  pending: '',
};

export function getApplicationPhaseLevel(phase?: string): StatusLevel {
  return phase ? APPLICATION_PHASE_LEVELS[phase] ?? 'warning' : '';
}

export function getStepPhaseLevel(phase?: string): StatusLevel {
  return phase ? STEP_PHASE_LEVELS[phase] ?? 'warning' : '';
}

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

function addPendingSteps(specSteps: SpecStep[], reported: WorkflowStepStatus[]) {
  const reportedNames = new Set(reported.map(step => step.name));
  const notStarted = specSteps
    .filter(step => step.name && !reportedNames.has(step.name))
    .map(step => ({ id: `spec-${step.name}`, name: step.name, type: step.type, phase: 'pending' }));
  return [...reported, ...notStarted] as WorkflowStepStatus[];
}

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

export function getHealthSummary(app: KubeVelaApplication): string {
  const rows = getComponentRows(app);
  if (rows.length === 0) {
    return '-';
  }
  return `${rows.filter(row => row.healthy).length}/${rows.length}`;
}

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
