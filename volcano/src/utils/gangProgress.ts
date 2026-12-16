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
 * Gang scheduling helpers for Volcano PodGroups.
 * A PodGroup is satisfied when ready members (running + succeeded) reach minMember.
 */

export function getReadyMemberCount(running: number, succeeded: number): number {
  return running + succeeded;
}

export function getGangProgressLabel(minMember: number, ready: number): string {
  if (minMember <= 0) {
    return '-';
  }

  if (ready >= minMember) {
    return 'Gang requirement met';
  }

  return `Gang incomplete (${ready}/${minMember} ready)`;
}

export function getGangProgressPercent(minMember: number, ready: number): number | null {
  if (minMember <= 0) {
    return null;
  }

  if (ready >= minMember) {
    return 100;
  }

  return Math.floor((ready / minMember) * 100);
}
