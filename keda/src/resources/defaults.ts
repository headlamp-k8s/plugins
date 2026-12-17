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
 * Defaults that KEDA and Kubernetes apply when a field is not set.
 *
 * These helpers use `??` rather than `||` so that an explicit 0, which is a
 * valid value for all of these fields, is shown as 0 and not as the default.
 *
 * This module has no Headlamp imports so it can be unit tested on its own.
 */

/** Kubernetes Job default for spec.backoffLimit. */
export const DEFAULT_JOB_BACKOFF_LIMIT = 6;

/**
 * Kubernetes defaults spec.parallelism and spec.completions to 1 for a Job
 * that sets neither. An explicit 0 is valid: parallelism 0 pauses the Job.
 */
export const DEFAULT_JOB_PARALLELISM = 1;
export const DEFAULT_JOB_COMPLETIONS = 1;

/** KEDA default for ScaledJob successfulJobsHistoryLimit and failedJobsHistoryLimit. */
export const DEFAULT_JOBS_HISTORY_LIMIT = 100;

/** KEDA default for ScaledObject cooldownPeriod, in seconds. */
export const DEFAULT_COOLDOWN_PERIOD = 300;

export function jobBackoffLimitOrDefault(backoffLimit?: number): number {
  return backoffLimit ?? DEFAULT_JOB_BACKOFF_LIMIT;
}

export function jobParallelismOrDefault(parallelism?: number): number {
  return parallelism ?? DEFAULT_JOB_PARALLELISM;
}

export function jobCompletionsOrDefault(completions?: number): number {
  return completions ?? DEFAULT_JOB_COMPLETIONS;
}

export function jobsHistoryLimitOrDefault(historyLimit?: number): number {
  return historyLimit ?? DEFAULT_JOBS_HISTORY_LIMIT;
}

export function cooldownPeriodOrDefault(cooldownPeriod?: number): number {
  return cooldownPeriod ?? DEFAULT_COOLDOWN_PERIOD;
}
