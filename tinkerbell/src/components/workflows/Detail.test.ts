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

import type { WorkflowTaskStatus } from '../../resources/workflow';
import { getTaskState, isFailedActionState } from './helpers';

describe('getTaskState', () => {
  it('uses the task state when it is available', () => {
    expect(getTaskState({ state: 'STATE_RUNNING' })).toBe('Running');
  });

  it('returns Running when any action is running', () => {
    const task: WorkflowTaskStatus = {
      actions: [{ state: 'STATE_SUCCESS' }, { state: 'STATE_RUNNING' }],
    };

    expect(getTaskState(task)).toBe('Running');
  });

  it('returns Failed when any action failed and none are running', () => {
    const task: WorkflowTaskStatus = {
      actions: [{ state: 'STATE_SUCCESS' }, { state: 'STATE_FAILED' }],
    };

    expect(getTaskState(task)).toBe('Failed');
  });

  it('returns Success when all actions succeeded', () => {
    const task: WorkflowTaskStatus = {
      actions: [{ state: 'STATE_SUCCESS' }, { state: 'SUCCESS' }],
    };

    expect(getTaskState(task)).toBe('Success');
  });

  it('returns Timeout when an action timed out and none are running or failed', () => {
    const task: WorkflowTaskStatus = {
      actions: [{ state: 'SUCCESS' }, { state: 'TIMEOUT' }, { state: 'PENDING' }],
    };

    expect(getTaskState(task)).toBe('Timeout');
  });

  it('returns Pending while the remaining actions wait to run', () => {
    const task: WorkflowTaskStatus = {
      actions: [{ state: 'SUCCESS' }, { state: 'PENDING' }],
    };

    expect(getTaskState(task)).toBe('Pending');
  });

  it('returns Unknown when no task or action state is available', () => {
    expect(getTaskState({ actions: [] })).toBe('Unknown');
  });
});

describe('isFailedActionState', () => {
  it('treats failed and timed-out actions as failed', () => {
    expect(isFailedActionState('FAILED')).toBe(true);
    expect(isFailedActionState('TIMEOUT')).toBe(true);
    expect(isFailedActionState('STATE_TIMEOUT')).toBe(true);
  });

  it('does not treat other states as failed', () => {
    for (const state of ['SUCCESS', 'RUNNING', 'PENDING', undefined]) {
      expect(isFailedActionState(state)).toBe(false);
    }
  });
});
