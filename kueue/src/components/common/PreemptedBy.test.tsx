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
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Workload } from '../../resources/workload';
import PreemptedBy from './PreemptedBy';

vi.mock('../../resources/workload', () => ({ Workload: { useList: vi.fn() } }));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ K8s: { ResourceClasses: {} } }));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: ({ kubeObject, children }: any) => (
    <a href={`/${kubeObject.cluster}/${kubeObject.metadata.name}`}>{children}</a>
  ),
}));

const useList = vi.mocked(Workload.useList) as unknown as ReturnType<typeof vi.fn>;
const preemptor = { uid: 'workload-uid', jobUid: 'job-uid' };
const workload = (uid: string, name: string) => ({
  cluster: 'east',
  metadata: {
    uid,
    name,
    namespace: 'research',
    ownerReferences: [{ apiVersion: 'batch/v1', kind: 'Job', name: 'training', uid: 'job-uid' }],
  },
});
const labelSelector = 'kueue.x-k8s.io/job-uid=job-uid';

function show() {
  return render(<PreemptedBy preemptor={preemptor} namespace="team" cluster="east" />).container;
}

describe('PreemptedBy', () => {
  afterEach(() => {
    cleanup();
    useList.mockReset();
  });

  it('links the Workload with the preemptor UID, not another one of the same job', () => {
    useList.mockReturnValue([
      [workload('other-uid', 'group-0'), workload('workload-uid', 'group-1')],
      null,
    ]);
    const container = show();
    expect(useList).toHaveBeenCalledTimes(1);
    expect(useList).toHaveBeenCalledWith({ cluster: 'east', namespace: undefined, labelSelector });
    expect(screen.getByText('research/group-1').getAttribute('href')).toBe('/east/group-1');
    expect(container.textContent).toBe('research/group-1 (Job/training)');
  });

  it('says when the preemptor is gone', () => {
    useList.mockReturnValue([[], null]);
    expect(show().textContent).toBe('A Workload that no longer exists');
  });

  it('falls back to its own namespace when listing the cluster is denied', () => {
    useList.mockImplementation(({ namespace }: { namespace?: string }) =>
      namespace ? [[workload('workload-uid', 'local')], null] : [null, { status: 403 }]
    );
    expect(show().textContent).toBe('research/local (Job/training)');
    expect(useList).toHaveBeenLastCalledWith({ cluster: 'east', namespace: 'team', labelSelector });
  });

  it('does not claim the preemptor is gone when it may be out of reach', () => {
    const message = 'A Workload in a namespace you cannot list, or one that no longer exists';
    useList.mockImplementation(({ namespace }: { namespace?: string }) =>
      namespace ? [[], null] : [null, { status: 403 }]
    );
    expect(show().textContent).toBe(message);
    cleanup();
    useList.mockReturnValue([null, { status: 403 }]);
    expect(show().textContent).toBe(message);
  });

  it('shows that it is loading', () => {
    useList.mockReturnValue([null, null]);
    expect(show().textContent).toBe('Loading...');
  });
});
