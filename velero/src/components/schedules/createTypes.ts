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

/** Values submitted by the Create Schedule form. */
export interface ScheduleCreateInput {
  /** DNS-1123 name of the Schedule in the Velero namespace. */
  name: string;
  /** Velero cron expression or @every duration. */
  schedule: string;
  /** Namespaces each scheduled backup includes. Empty means all namespaces. */
  includedNamespaces: string[];
  /** Namespaces each scheduled backup leaves out. */
  excludedNamespaces: string[];
  /** TTL applied to backups this schedule creates, for example 720h0m0s. */
  ttl: string;
  /** When true, the schedule is created paused. */
  paused: boolean;
}

/** Props for the Create Schedule form. Namespace options are scoped to one cluster. */
export interface ScheduleCreateFormProps {
  /** Namespace names the user may pick. Typed names are also accepted. */
  namespaces: string[];
  onSubmit: (values: ScheduleCreateInput) => Promise<void>;
  onCancel: () => void;
}
