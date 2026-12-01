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

import { TaskSpec } from '../../resources/job';
import { getTaskRows } from './detailRows';

// The Go API marks `replicas` as omitempty, so a task with 0 replicas has no such field.
const zeroReplicaTask = { name: 'worker', template: {} } as unknown as TaskSpec;

describe('getTaskRows', () => {
  it('shows 0 replicas when the replicas field is missing', () => {
    const rows = getTaskRows(zeroReplicaTask, 0);

    expect(rows.find(row => row.name === 'Replicas')?.value).toBe(0);
  });

  it('defaults Min Available to 0 when replicas and minAvailable are missing', () => {
    const rows = getTaskRows(zeroReplicaTask, 0);

    expect(rows.find(row => row.name === 'Min Available')?.value).toBe(0);
  });
});
