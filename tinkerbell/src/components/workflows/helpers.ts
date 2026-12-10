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

import { normalizeState } from '../../resources/common';
import type { Workflow, WorkflowTaskStatus } from '../../resources/workflow';
import { fallback } from '../common/listHelpers';

/**
 * Gets a user-facing workflow state from supported status shapes.
 *
 * @param item - Workflow resource to inspect.
 * @returns Normalized workflow state.
 */
export function getWorkflowState(item: Workflow): string {
  return normalizeState(item.status?.state ?? item.status?.currentState?.state);
}

/**
 * Gets the current task only while the workflow is actively running.
 *
 * Completed and pending workflows may keep stale currentState data, so hiding it
 * outside Running avoids presenting old task names as active progress.
 *
 * @param item - Workflow resource to inspect.
 * @returns Current task while running, or fallback otherwise.
 */
export function getCurrentTask(item: Workflow): string {
  if (getWorkflowState(item) !== 'Running') {
    return fallback(undefined);
  }

  return fallback(item.status?.currentState?.taskName);
}

/**
 * Gets the current action only while the workflow is actively running.
 *
 * Completed and pending workflows may keep stale currentState data, so hiding it
 * outside Running avoids presenting old action names as active progress.
 *
 * @param item - Workflow resource to inspect.
 * @returns Current action while running, or fallback otherwise.
 */
export function getCurrentAction(item: Workflow): string {
  if (getWorkflowState(item) !== 'Running') {
    return fallback(undefined);
  }

  return fallback(item.status?.currentState?.actionName);
}

/**
 * Gets a task state from its actions when the task has no direct state field.
 *
 * @param task - Workflow task status entry.
 * @returns Normalized task state.
 */
export function getTaskState(task: WorkflowTaskStatus): string {
  if (task.state) {
    return normalizeState(task.state);
  }

  const actionStates = task.actions?.map(action => normalizeState(action.state)) ?? [];
  const running = normalizeState('RUNNING');
  const failed = normalizeState('FAILED');
  const timeout = normalizeState('TIMEOUT');
  const success = normalizeState('SUCCESS');
  const pending = normalizeState('PENDING');

  if (actionStates.includes(running)) {
    return running;
  }
  if (actionStates.includes(failed)) {
    return failed;
  }
  // An action that ran past its timeout ends the workflow like a failed one.
  if (actionStates.includes(timeout)) {
    return timeout;
  }
  if (actionStates.length && actionStates.every(state => state === success)) {
    return success;
  }
  // The remaining actions wait for the agent to pick them up.
  if (actionStates.includes(pending)) {
    return pending;
  }

  return normalizeState(undefined);
}

/**
 * Reports whether an action ended without success: it failed, or it ran past its timeout.
 *
 * @param state - Raw action state.
 * @returns True for failed and timed-out actions.
 */
export function isFailedActionState(state: unknown): boolean {
  return ['Failed', 'Timeout'].includes(normalizeState(state));
}
