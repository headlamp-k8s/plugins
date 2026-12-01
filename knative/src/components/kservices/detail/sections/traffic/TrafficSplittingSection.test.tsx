/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { render } from '@testing-library/react';
import React from 'react';
import type { KRevisionResource, KService } from '../../../../../resources/knative';

const testState = vi.hoisted(() => ({
  tableRenderCount: 0,
  latestData: [] as Array<{ id?: string; percent?: number }>,
  isEditMode: false,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: ({ children }: { children?: React.ReactNode }) => children,
  SectionBox: ({ children }: { children?: React.ReactNode }) => children,
  SimpleTable: ({ data }: { data: Array<{ id?: string; percent?: number }> }) => {
    testState.tableRenderCount += 1;
    testState.latestData = data;

    if (testState.tableRenderCount > 20) {
      throw new Error('TrafficSplittingSection render loop detected');
    }

    return null;
  },
}));

vi.mock('../../hooks/useKServiceEditMode', () => ({
  useKServiceEditMode: () => ({ isEditMode: testState.isEditMode, setIsEditMode: () => {} }),
}));

vi.mock('../../permissions/KServicePermissionsProvider', () => ({
  useKServicePermissions: () => ({ canPatchKService: true, isLoading: false }),
}));

vi.mock('../../../../common/notifications/useNotify', () => ({
  useNotify: () => ({ notifySuccess: () => {}, notifyError: () => {} }),
}));

import TrafficSplittingSection from './TrafficSplittingSection';

function makeKService(): KService {
  const kservice = {
    metadata: {
      name: 'hello',
      namespace: 'default',
      uid: 'hello-uid',
      creationTimestamp: '2025-01-01T00:00:00Z',
    },
    spec: {
      traffic: [{ revisionName: 'hello-00001', percent: 100 }],
      template: {
        spec: {
          containers: [
            { image: 'gcr.io/knative-samples/helloworld-go', ports: [{ containerPort: 8080 }] },
          ],
        },
      },
    },
    status: {
      traffic: [{ revisionName: 'hello-00001', percent: 100 }],
      latestReadyRevisionName: 'hello-00001',
      conditions: [{ type: 'Ready', status: 'True' }],
    },
    patch: vi.fn().mockResolvedValue({}),
  } satisfies Pick<KService, 'metadata' | 'spec' | 'status' | 'patch'>;

  return kservice as unknown as KService;
}

function makeRevisions(): KRevisionResource[] {
  return [
    {
      apiVersion: 'serving.knative.dev/v1',
      kind: 'Revision',
      metadata: {
        name: 'hello-00001',
        uid: 'hello-00001-uid',
        creationTimestamp: '2025-01-01T00:00:00Z',
      },
      status: {
        conditions: [{ type: 'Ready', status: 'True', reason: 'Ready' }],
      },
    },
  ];
}

describe('TrafficSplittingSection', () => {
  beforeEach(() => {
    testState.tableRenderCount = 0;
    testState.latestData = [];
    testState.isEditMode = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('settles in read-only mode without repeatedly resetting traffic state', () => {
    expect(() =>
      render(
        <TrafficSplittingSection
          cluster="test-cluster"
          kservice={makeKService()}
          revisions={makeRevisions()}
        />
      )
    ).not.toThrow();

    expect(testState.tableRenderCount).toBeGreaterThan(0);
    expect(testState.tableRenderCount).toBeLessThanOrEqual(20);

    expect(testState.latestData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'hello-00001',
        }),
      ])
    );
  });

  it('resets state when switching from edit mode back to view mode', () => {
    const kservice = makeKService();
    const revisions = makeRevisions();

    testState.isEditMode = true;
    const { rerender } = render(
      <TrafficSplittingSection
        cluster="test-cluster"
        kservice={kservice}
        revisions={revisions}
      />
    );

    const countAfterEditRender = testState.tableRenderCount;

    testState.isEditMode = false;
    rerender(
      <TrafficSplittingSection
        cluster="test-cluster"
        kservice={kservice}
        revisions={revisions}
      />
    );

    // The reset effect fires on isEditMode false and calls resetSection(), which
    // writes to state and causes at least one additional render cycle beyond the
    // rerender itself. Without the [isEditMode] dependency the transition would
    // not trigger resetSection and the extra render would not occur.
    expect(testState.tableRenderCount).toBeGreaterThan(countAfterEditRender + 1);

    expect(testState.latestData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'hello-00001' }),
      ])
    );
  });
});
