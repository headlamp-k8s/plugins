/*
 * Copyright 2026 The Kubernetes Authors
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

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { agentSandboxMapSource } from './agentSandboxMap';

const headlamp = vi.hoisted(() => ({
  selected: ['full'],
  namespaces: new Set<string>(),
  request: vi.fn(),
  sandboxes: vi.fn(),
  claims: vi.fn(),
  pools: vi.fn(),
  templates: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request: headlamp.request },
  K8s: { useSelectedClusters: () => headlamp.selected },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: () => null,
}));

vi.mock('react-redux', () => ({
  useSelector: (selector: (state: { filter: { namespaces: Set<string> } }) => unknown) =>
    selector({ filter: { namespaces: headlamp.namespaces } }),
}));

vi.mock('../resources', () => ({
  Sandbox: { useList: headlamp.sandboxes },
  SandboxClaim: { apiName: 'sandboxclaims', useList: headlamp.claims },
  SandboxWarmPool: { apiName: 'sandboxwarmpools', useList: headlamp.pools },
  SandboxTemplate: { apiName: 'sandboxtemplates', useList: headlamp.templates },
}));

function discovered(...names: string[]) {
  return { resources: names.map(name => ({ name })) };
}

function resource(uid: string, name: string, cluster = 'full', namespace = 'demo') {
  return { cluster, metadata: { uid, name, namespace } };
}

const template = resource('template', 'python');
const pool = {
  ...resource('pool', 'python-pool'),
  spec: { sandboxTemplateRef: { name: 'python' } },
};
const claim = {
  ...resource('claim', 'demo-claim'),
  spec: { warmPoolRef: { name: 'python-pool' } },
};
const claimOwner = {
  apiVersion: 'extensions.agents.x-k8s.io/v1beta1',
  controller: true,
  kind: 'SandboxClaim',
  uid: 'claim',
};
const sandbox = resource('sandbox', 'demo-sandbox');
const assignedSandbox = {
  ...sandbox,
  metadata: { ...sandbox.metadata, ownerReferences: [claimOwner] },
};

beforeEach(() => {
  headlamp.selected = ['full'];
  headlamp.namespaces = new Set();
  headlamp.request.mockReset();
  headlamp.request.mockResolvedValue(
    discovered('sandboxclaims', 'sandboxwarmpools', 'sandboxtemplates')
  );
  headlamp.sandboxes.mockReset().mockReturnValue([[]]);
  headlamp.claims.mockReset().mockReturnValue([[]]);
  headlamp.pools.mockReset().mockReturnValue([[]]);
  headlamp.templates.mockReset().mockReturnValue([[]]);
});

afterEach(cleanup);

it('shows pool and template references before a Claim owns a Sandbox', async () => {
  headlamp.claims.mockReturnValue([[claim]]);
  headlamp.pools.mockReturnValue([[pool]]);
  headlamp.templates.mockReturnValue([[template]]);
  const { result, rerender } = renderHook(agentSandboxMapSource.useData);

  await waitFor(() => {
    expect(result.current.edges.map(edge => edge.id)).toEqual(['claim-pool', 'pool-template']);
  });
  headlamp.sandboxes.mockReturnValue([[assignedSandbox]]);
  rerender();
  expect(result.current.edges.map(edge => edge.id)).toEqual([
    'claim-pool',
    'pool-template',
    'claim-sandbox',
  ]);

  headlamp.pools.mockReturnValue([[]]);
  rerender();
  expect(result.current.nodes.map(node => node.id)).toContain('claim');
  expect(result.current.edges.map(edge => edge.id)).toEqual(['claim-sandbox']);
});

it('keeps references within the selected namespace and cluster', async () => {
  headlamp.selected = ['full', 'other'];
  headlamp.namespaces = new Set(['demo']);
  headlamp.claims.mockReturnValue([[claim]]);
  headlamp.pools.mockReturnValue([
    [
      { ...pool, ...resource('other-cluster-pool', pool.metadata.name, 'other') },
      {
        ...pool,
        ...resource('other-namespace-pool', pool.metadata.name, 'full', 'other-namespace'),
      },
    ],
  ]);
  headlamp.sandboxes.mockReturnValue([
    [
      {
        ...assignedSandbox,
        ...resource('other-cluster-sandbox', sandbox.metadata.name, 'other'),
        metadata: {
          ...sandbox.metadata,
          uid: 'other-cluster-sandbox',
          ownerReferences: [claimOwner],
        },
      },
    ],
  ]);
  const { result } = renderHook(agentSandboxMapSource.useData);

  await waitFor(() => expect(result.current.nodes.map(node => node.id)).toContain('claim'));
  expect(headlamp.pools).toHaveBeenLastCalledWith({
    clusters: ['full', 'other'],
    namespace: ['demo'],
  });
  expect(result.current.nodes.map(node => node.id)).not.toContain('other-namespace-pool');
  expect(result.current.edges).toEqual([]);
});

it.each([
  { uid: 'deleted-claim' },
  { kind: 'SandboxWarmPool' },
  { apiVersion: 'example.com/v1' },
  { controller: false },
])('does not infer allocation from a Sandbox whose owner differs by %o', async replacement => {
  headlamp.claims.mockReturnValue([[claim]]);
  headlamp.sandboxes.mockReturnValue([
    [
      {
        ...sandbox,
        metadata: { ...sandbox.metadata, ownerReferences: [{ ...claimOwner, ...replacement }] },
      },
    ],
  ]);
  const { result } = renderHook(agentSandboxMapSource.useData);

  await waitFor(() => expect(result.current.nodes.map(node => node.id)).toContain('claim'));
  expect(result.current.edges).toEqual([]);
});

it.each([404, 403])('keeps core Sandboxes visible when discovery returns %i', async status => {
  headlamp.request.mockRejectedValue({ status });
  headlamp.sandboxes.mockReturnValue([[sandbox]]);
  const { result } = renderHook(agentSandboxMapSource.useData);

  await waitFor(() => expect(headlamp.request).toHaveBeenCalled());
  expect(result.current.nodes.map(node => node.id)).toEqual(['sandbox']);
  expect(headlamp.claims).toHaveBeenLastCalledWith({ clusters: [], namespace: undefined });
});

it('clears old cluster data and ignores discovery that resolves after a cluster switch', async () => {
  let publishOldDiscovery: (value: ReturnType<typeof discovered>) => void = () => {};
  headlamp.request.mockImplementationOnce(
    () =>
      new Promise<ReturnType<typeof discovered>>(resolve => {
        publishOldDiscovery = resolve;
      })
  );
  headlamp.sandboxes.mockReturnValue([[sandbox]]);
  headlamp.claims.mockReturnValue([[claim]]);
  const { result, rerender } = renderHook(agentSandboxMapSource.useData);
  expect(result.current.nodes.map(node => node.id)).toEqual(['sandbox']);

  headlamp.selected = ['core'];
  headlamp.request.mockRejectedValue({ status: 404 });
  rerender();
  await act(async () => publishOldDiscovery(discovered('sandboxclaims')));

  expect(result.current.nodes).toEqual([]);
  expect(headlamp.sandboxes).toHaveBeenLastCalledWith({ clusters: ['core'], namespace: undefined });
  expect(headlamp.claims).toHaveBeenLastCalledWith({ clusters: [], namespace: undefined });
});

it('enables only extensions served by all selected clusters', async () => {
  headlamp.selected = ['full', 'partial'];
  headlamp.request
    .mockResolvedValueOnce(discovered('sandboxclaims', 'sandboxwarmpools'))
    .mockResolvedValueOnce(discovered('sandboxclaims'));
  headlamp.claims.mockReturnValue([[claim]]);
  headlamp.pools.mockReturnValue([[pool]]);
  const { result } = renderHook(agentSandboxMapSource.useData);

  await waitFor(() => expect(result.current.nodes.map(node => node.id)).toEqual(['claim']));
  expect(headlamp.pools).toHaveBeenLastCalledWith({ clusters: [], namespace: undefined });
  expect(result.current.edges).toEqual([]);
});
