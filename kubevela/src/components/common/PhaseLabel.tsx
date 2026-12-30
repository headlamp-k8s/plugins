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

import { StatusLabel } from '@kinvolk/headlamp-plugin/lib/components/common';
import { StatusLevel } from '../../resources/applicationStatus';

/**
 * Shows a phase as a colored status label.
 *
 * @param props.phase - The phase text; "-" is shown when it is empty.
 * @param props.level - The label color.
 * @returns The label.
 */
export function PhaseLabel(props: { phase?: string; level: StatusLevel }) {
  return props.phase ? <StatusLabel status={props.level}>{props.phase}</StatusLabel> : <>-</>;
}

/**
 * Shows "Healthy" or "Unhealthy" as a status label.
 *
 * @param props.healthy - The health; "-" is shown when it is not known.
 * @returns The label.
 */
export function HealthLabel(props: { healthy?: boolean }) {
  if (props.healthy === undefined) {
    return <>-</>;
  }
  return (
    <StatusLabel status={props.healthy ? 'success' : 'error'}>
      {props.healthy ? 'Healthy' : 'Unhealthy'}
    </StatusLabel>
  );
}
