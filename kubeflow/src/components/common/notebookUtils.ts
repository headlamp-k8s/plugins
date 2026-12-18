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

import { StatusLabelProps } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { ChipProps } from '@mui/material/Chip';
import type { TFunction } from 'i18next';

/**
 * Normalizes HTTP/API errors encountered during resource fetching into
 * user-friendly UI strings ('Not authorized', 'Not installed', etc).
 */
export function describeResourceError(error: any, t?: TFunction): string | null {
  if (!error) return null;

  const status = typeof error === 'object' && error !== null ? (error as any).status : undefined;
  if (status === 401 || status === 403) return t ? t('Not authorized') : 'Not authorized';
  if (status === 404) return t ? t('Not installed') : 'Not installed';
  return t ? t('Unavailable') : 'Unavailable';
}

/**
 * UI metadata derived from a Kubeflow Notebook custom resource.
 *
 * @see {@link https://github.com/kubeflow/manifests/blob/master/applications/jupyter/notebook-controller/upstream/crd/bases/kubeflow.org_notebooks.yaml | Kubeflow Notebook CRD}
 */
export interface NotebookStatus {
  /** Human-readable status text shown in notebook tables and badges. */
  label: string;
  /** Headlamp status variant used to color the rendered status badge. */
  status: StatusLabelProps['status'];
  /** Iconify icon name paired with the derived notebook state. */
  icon: string;
  /** Optional controller reason or message surfaced in a tooltip. */
  reason?: string;
}

/**
 * Display metadata inferred from a Kubeflow Notebook image reference.
 *
 * @see {@link https://github.com/kubeflow/manifests/blob/master/applications/jupyter/notebook-controller/upstream/crd/bases/kubeflow.org_notebooks.yaml | Kubeflow Notebook CRD}
 */
export interface NotebookType {
  /** User-facing notebook flavor label. */
  label: string;
  /** Iconify icon name associated with the notebook flavor. */
  icon: string;
  /** Theme color used when rendering the notebook flavor badge. */
  color: ChipProps['color'];
}

/**
 * Derives a human-readable status from a Notebook's jsonData (i.e. the raw `.status` object).
 * Always pass `item?.jsonData` (not the item wrapper).
 *
 * @see {@link https://github.com/kubeflow/manifests/blob/master/applications/jupyter/notebook-controller/upstream/crd/bases/kubeflow.org_notebooks.yaml | Kubeflow Notebook CRD}
 */
export function getNotebookStatus(jsonData: any): NotebookStatus {
  const conditions = jsonData?.status?.conditions || [];
  const readyReplicas = jsonData?.status?.readyReplicas;
  const containerState = jsonData?.status?.containerState || {};

  // A notebook being deleted has a deletionTimestamp set by the API server.
  // Check this before the stopped annotation so a stopped notebook that is
  // also being deleted shows "Terminating" rather than "Stopped".
  if (jsonData?.metadata?.deletionTimestamp) {
    return { label: 'Terminating', status: '', icon: 'mdi:timer-sand' };
  }

  // The controller scales a notebook to 0 replicas while it has the
  // kubeflow-resource-stopped annotation, whatever its value. Ready replicas
  // together with the annotation mean the notebook is still stopping.
  if (jsonData?.metadata?.annotations?.['kubeflow-resource-stopped'] !== undefined) {
    if (readyReplicas && readyReplicas > 0) {
      return { label: 'Stopping', status: '', icon: 'mdi:stop-circle-outline' };
    }
    return { label: 'Stopped', status: '', icon: 'mdi:stop-circle-outline' };
  }

  if (readyReplicas && readyReplicas > 0) {
    return { label: 'Running', status: 'success', icon: 'mdi:check-circle' };
  }

  const failedCond = conditions.find((c: any) => c.type === 'Failed' && c.status === 'True');
  if (failedCond) {
    return {
      label: 'Failed',
      status: 'error',
      icon: 'mdi:alert-circle',
      reason: failedCond.reason || failedCond.message,
    };
  }

  // Check for waiting container state (ImagePullBackOff, CrashLoopBackOff, etc.)
  if (containerState?.waiting) {
    const reason = containerState.waiting.reason || 'Waiting';
    const isError =
      reason.includes('BackOff') || reason.includes('Error') || reason.includes('ErrImage');
    return {
      label: reason,
      status: isError ? 'error' : '',
      icon: isError ? 'mdi:alert-circle' : 'mdi:clock-outline',
      reason: containerState.waiting.message,
    };
  }

  // Check conditions for explicit waiting/error states
  const waitingCond = conditions.find((c: any) => c.type === 'Waiting' && c.status === 'True');
  if (waitingCond) {
    const reason = waitingCond.reason || 'Waiting';
    const isError =
      reason.includes('BackOff') || reason.includes('Error') || reason.includes('ErrImage');
    return {
      label: reason,
      status: isError ? 'error' : '',
      icon: isError ? 'mdi:alert-circle' : 'mdi:clock-outline',
      reason: waitingCond.message,
    };
  }

  const runningCond = conditions.find(
    (c: any) => (c.type === 'Running' || c.type === 'Ready') && c.status === 'True'
  );
  if (runningCond) {
    return { label: 'Running', status: 'success', icon: 'mdi:check-circle' };
  }

  if (containerState?.terminated) {
    return {
      label: containerState.terminated.reason || 'Terminated',
      status: 'error',
      icon: 'mdi:stop-circle',
      reason: `Exit code: ${containerState.terminated.exitCode}`,
    };
  }

  if (conditions.length > 0) {
    const lastCond = conditions[conditions.length - 1];
    return { label: lastCond.type || 'Pending', status: '', icon: 'mdi:clock-outline' };
  }

  return { label: 'Pending', status: '', icon: 'mdi:clock-outline' };
}

/**
 * Returns whether a derived NotebookStatus represents a pending/starting state.
 * Excludes Running, Stopped, Stopping, Terminating, and error states.
 */
export function isNotebookPending({ label, status }: NotebookStatus): boolean {
  return (
    label === 'Pending' ||
    label === 'Waiting' ||
    (!status &&
      label !== 'Running' &&
      label !== 'Stopped' &&
      label !== 'Stopping' &&
      label !== 'Terminating')
  );
}

/**
 * Derives the notebook type (Jupyter / VS Code / RStudio / Custom) from a container image string.
 *
 * @see {@link https://github.com/kubeflow/manifests/blob/master/applications/jupyter/notebook-controller/upstream/crd/bases/kubeflow.org_notebooks.yaml | Kubeflow Notebook CRD}
 */
export function getNotebookType(image: string | undefined | null): NotebookType {
  const lower = (image || '').toLowerCase();
  if (
    lower.includes('jupyter') ||
    lower.includes('scipy') ||
    lower.includes('tensorflow') ||
    lower.includes('pytorch')
  ) {
    return { label: 'Jupyter', icon: 'mdi:language-python', color: 'warning' };
  }
  if (lower.includes('code') || lower.includes('vscode') || lower.includes('codeserver')) {
    return { label: 'VS Code', icon: 'mdi:microsoft-visual-studio-code', color: 'info' };
  }
  if (lower.includes('rstudio') || lower.includes('tidyverse')) {
    return { label: 'RStudio', icon: 'mdi:language-r', color: 'secondary' };
  }
  return { label: 'Custom', icon: 'mdi:cube-outline', color: 'default' };
}

/**
 * UI metadata derived from a Kubeflow Profile custom resource.
 *
 * @see {@link https://github.com/kubeflow/manifests/blob/master/applications/profiles/upstream/crd/bases/kubeflow.org_profiles.yaml | Kubeflow Profile CRD}
 */
export interface ProfileStatus {
  /** Human-readable profile status label shown in tables and detail views. */
  label: string;
  /** Headlamp status variant used to style the profile status badge. */
  status: StatusLabelProps['status'];
  /** Iconify icon name paired with the derived profile state. */
  icon: string;
  /** Optional controller message surfaced when the profile is not ready. */
  reason?: string;
}

/**
 * Derives a human-readable status from a Profile's jsonData.
 * Always pass `item?.jsonData` (not the item wrapper).
 *
 * @see {@link https://github.com/kubeflow/manifests/blob/master/applications/profiles/upstream/crd/bases/kubeflow.org_profiles.yaml | Kubeflow Profile CRD}
 */
export function getProfileStatus(jsonData: any): ProfileStatus {
  const conditions = jsonData?.status?.conditions || [];

  if (conditions.length === 0) {
    return { label: 'Active', status: 'success', icon: 'mdi:check-circle' };
  }

  const readyCond = conditions.find((c: any) => c.type === 'Ready');
  if (readyCond) {
    const isReady = readyCond.status === 'True';
    return {
      label: isReady ? 'Ready' : 'Not Ready',
      status: isReady ? 'success' : 'error',
      icon: isReady ? 'mdi:check-circle' : 'mdi:alert-circle',
      reason: !isReady ? readyCond.message : undefined,
    };
  }

  const lastCond = conditions[conditions.length - 1];
  return {
    label: lastCond?.type || 'Unknown',
    status: '',
    icon: 'mdi:clock-outline',
  };
}

export const MEMORY_TO_GI_MULTIPLIER: Record<string, number> = {
  Ki: 1 / (1024 * 1024),
  Mi: 1 / 1024,
  Gi: 1,
  Ti: 1024,
  K: 1000 / 1024 ** 3,
  M: 1000 ** 2 / 1024 ** 3,
  G: 1000 ** 3 / 1024 ** 3,
  T: 1000 ** 4 / 1024 ** 3,
};

export function parseCpuQuantity(value: unknown): number {
  const quantity = `${value ?? '0'}`.trim();
  if (!quantity) {
    return 0;
  }
  if (quantity.endsWith('n')) {
    const nanoCores = Number.parseFloat(quantity.slice(0, -1));
    return Number.isFinite(nanoCores) ? nanoCores / 1e9 : 0;
  }
  if (quantity.endsWith('u')) {
    const microCores = Number.parseFloat(quantity.slice(0, -1));
    return Number.isFinite(microCores) ? microCores / 1e6 : 0;
  }
  if (quantity.endsWith('m')) {
    const milliCores = Number.parseFloat(quantity.slice(0, -1));
    return Number.isFinite(milliCores) ? milliCores / 1000 : 0;
  }
  const cores = Number.parseFloat(quantity);
  return Number.isFinite(cores) ? cores : 0;
}

export function parseMemoryQuantity(value: unknown): number {
  const quantity = `${value ?? '0'}`.trim();
  if (!quantity) {
    return 0;
  }
  const match = quantity.match(/^([0-9]*\.?[0-9]+)(Ki|Mi|Gi|Ti|K|M|G|T)?$/);
  if (!match) {
    return 0;
  }
  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount)) {
    return 0;
  }
  const unit = match[2] || '';
  if (unit === '') {
    return amount / 1024 ** 3; // Treat unit-less as bytes
  }
  return amount * (MEMORY_TO_GI_MULTIPLIER[unit] ?? 0);
}

export function aggregateNotebookResources(notebooks: any[]) {
  return notebooks.reduce(
    (acc, nb) => {
      // Accommodate both wrapped and unwrapped items
      const spec = nb?.jsonData?.spec ?? nb?.spec;
      const containers = spec?.template?.spec?.containers || [];
      containers.forEach((container: any) => {
        const requests = container?.resources?.requests || {};
        acc.cpu += parseCpuQuantity(requests.cpu);
        acc.memory += parseMemoryQuantity(requests.memory);
        const limits = container?.resources?.limits || {};
        const requestedGpu =
          requests['nvidia.com/gpu'] ??
          requests['amd.com/gpu'] ??
          limits['nvidia.com/gpu'] ??
          limits['amd.com/gpu'] ??
          '0';
        acc.gpu += Number.parseInt(`${requestedGpu}`, 10) || 0;
      });
      return acc;
    },
    { cpu: 0, memory: 0, gpu: 0 }
  );
}
