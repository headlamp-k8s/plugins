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

import { describe, expect, it, vi } from 'vitest';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    cluster: {
      KubeObject: class KubeObject {
        jsonData: any;
        metadata: any;

        constructor(jsonData: any) {
          this.jsonData = jsonData;
          this.metadata = jsonData.metadata;
        }
      },
    },
  },
}));

import { ArgoAppProject, type KubeArgoAppProject } from './appproject';

describe('ArgoAppProject', () => {
  it('exposes expected CRD metadata and details route', () => {
    expect(ArgoAppProject.kind).toBe('AppProject');
    expect(ArgoAppProject.apiName).toBe('appprojects');
    expect(ArgoAppProject.apiVersion).toBe('argoproj.io/v1alpha1');
    expect(ArgoAppProject.isNamespaced).toBe(true);
    expect(ArgoAppProject.detailsRoute).toBe('/argocd/projects/:namespace/:name');
  });

  it('returns populated spec fields including whitelists and blacklists', () => {
    const project = new ArgoAppProject({
      apiVersion: 'argoproj.io/v1alpha1',
      kind: 'AppProject',
      metadata: { name: 'platform', namespace: 'argocd', uid: 'proj-uid' },
      spec: {
        description: 'Platform team project',
        sourceRepos: ['https://github.com/example/platform.git'],
        destinations: [{ server: 'https://kubernetes.default.svc', namespace: 'platform-*' }],
        clusterResourceWhitelist: [{ group: '', kind: 'Namespace' }],
        clusterResourceBlacklist: [{ group: '*', kind: 'CustomResourceDefinition' }],
        namespaceResourceWhitelist: [{ group: 'apps', kind: 'Deployment' }],
        namespaceResourceBlacklist: [{ group: '', kind: 'ResourceQuota' }],
        roles: [{ name: 'deployer', description: 'Deploy role', groups: ['platform-devs'] }],
      },
    } as KubeArgoAppProject);

    expect(project.description).toBe('Platform team project');
    expect(project.sourceRepos).toEqual(['https://github.com/example/platform.git']);
    expect(project.destinations).toEqual([
      { server: 'https://kubernetes.default.svc', namespace: 'platform-*' },
    ]);
    expect(project.clusterResourceWhitelist).toEqual([{ group: '', kind: 'Namespace' }]);
    expect(project.clusterResourceBlacklist).toEqual([
      { group: '*', kind: 'CustomResourceDefinition' },
    ]);
    expect(project.namespaceResourceWhitelist).toEqual([{ group: 'apps', kind: 'Deployment' }]);
    expect(project.namespaceResourceBlacklist).toEqual([{ group: '', kind: 'ResourceQuota' }]);
    expect(project.roles).toEqual([
      { name: 'deployer', description: 'Deploy role', groups: ['platform-devs'] },
    ]);
  });

  it('returns safe defaults when spec is undefined or fields are omitted', () => {
    const withoutSpec = new ArgoAppProject({
      apiVersion: 'argoproj.io/v1alpha1',
      kind: 'AppProject',
      metadata: { name: 'empty', namespace: 'argocd', uid: 'empty-uid' },
    } as KubeArgoAppProject);

    expect(withoutSpec.spec).toEqual({});
    expect(withoutSpec.description).toBe('');
    expect(withoutSpec.sourceRepos).toEqual([]);
    expect(withoutSpec.destinations).toEqual([]);
    expect(withoutSpec.clusterResourceWhitelist).toEqual([]);
    expect(withoutSpec.clusterResourceBlacklist).toEqual([]);
    expect(withoutSpec.namespaceResourceWhitelist).toEqual([]);
    expect(withoutSpec.namespaceResourceBlacklist).toEqual([]);
    expect(withoutSpec.roles).toEqual([]);
  });
});
