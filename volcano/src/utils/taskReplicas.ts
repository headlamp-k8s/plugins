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

/**
 * Replica helpers for Volcano Job tasks.
 * The Go API marks `replicas` as omitempty, so a task with 0 replicas has no such field.
 */

type TaskWithReplicas = { replicas?: number };

/**
 * Returns the replica count of a task, treating a missing value as 0.
 *
 * @param task Task whose replicas should be read.
 * @returns Number of replicas, or 0 when the field is absent.
 */
export function getTaskReplicas(task: TaskWithReplicas): number {
  return task.replicas ?? 0;
}

/**
 * Sums the replicas of all tasks, treating a missing value as 0.
 *
 * @param tasks Tasks to sum, if any.
 * @returns Total number of replicas across tasks.
 */
export function getTotalReplicas(tasks?: TaskWithReplicas[]): number {
  return tasks?.reduce((total, task) => total + getTaskReplicas(task), 0) ?? 0;
}
