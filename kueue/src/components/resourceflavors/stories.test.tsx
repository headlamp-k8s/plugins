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
 *
 * Renders the ResourceFlavor List and Detail pages the way their stories do,
 * through TestProvider and the StorybookMocks fixtures, so the story data is
 * covered by tests even though storyshots are deprecated.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setStorybookResourceFlavors } from '../common/StorybookMocks';
import { TestProvider } from '../common/TestProvider';
import { allResourceFlavors } from './__fixtures__/mockData';
import ResourceFlavorDetail from './Detail';
import ResourceFlavorList from './List';

// The installation check asks the backend for the Kueue API group; answer as
// a cluster with Kueue installed instead of making a real request.
vi.mock('@kinvolk/headlamp-plugin/lib/ApiProxy', () => ({
  clusterRequest: vi.fn(async () => ({})),
  request: vi.fn(async () => ({})),
}));

// jsdom has no ResizeObserver, which the resource table uses.
(globalThis as any).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe('ResourceFlavor stories', () => {
  afterEach(cleanup);

  it('renders the populated list', async () => {
    setStorybookResourceFlavors(allResourceFlavors);
    render(
      <TestProvider>
        <ResourceFlavorList />
      </TestProvider>
    );
    expect(await screen.findByText('default-flavor')).toBeTruthy();
    expect(screen.getByText('spot-flavor')).toBeTruthy();
    expect(screen.getByText('topology-aware-flavor')).toBeTruthy();
  });

  it('renders the empty list', async () => {
    setStorybookResourceFlavors([]);
    render(
      <TestProvider>
        <ResourceFlavorList />
      </TestProvider>
    );
    expect(await screen.findByText(/no data/i)).toBeTruthy();
  });

  it('renders the spot flavor detail with its related ClusterQueue', async () => {
    setStorybookResourceFlavors(allResourceFlavors);
    render(
      <TestProvider>
        <ResourceFlavorDetail name="spot-flavor" />
      </TestProvider>
    );
    expect(await screen.findByText('team-a')).toBeTruthy();
  });

  it('renders the topology flavor detail with no related ClusterQueues', async () => {
    setStorybookResourceFlavors(allResourceFlavors);
    render(
      <TestProvider>
        <ResourceFlavorDetail name="topology-aware-flavor" />
      </TestProvider>
    );
    expect(await screen.findByText('No ClusterQueue uses this ResourceFlavor.')).toBeTruthy();
  });
});
