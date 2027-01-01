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

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  ResourceListView: () => null,
}));

vi.mock('../../resources/appproject', () => ({
  ArgoAppProject: class ArgoAppProject {},
}));

import { ArgoAppProject } from '../../resources/appproject';
import AppProjectList from './List';

describe('AppProjectList', () => {
  it('renders Argo CD Projects columns with expected fallbacks and counts', () => {
    const element = AppProjectList();

    expect(element.props.title).toBe('Argo CD Projects');
    expect(element.props.resourceClass).toBe(ArgoAppProject);

    const columns = element.props.columns as Array<
      string | { id: string; label: string; getValue: (project: any) => string }
    >;
    const byId = Object.fromEntries(
      columns
        .filter((col): col is Exclude<typeof col, string> => typeof col !== 'string')
        .map(col => [col.id, col])
    );

    const project = {
      description: '',
      sourceRepos: ['https://github.com/example/a.git', 'https://github.com/example/b.git'],
      destinations: [{ server: 'https://kubernetes.default.svc', namespace: '*' }],
    };

    expect(columns).toContain('name');
    expect(columns).toContain('namespace');
    expect(columns).toContain('age');
    expect(byId['description'].getValue(project)).toBe('-');
    expect(byId['description'].getValue({ ...project, description: 'Team platform' })).toBe(
      'Team platform'
    );
    expect(byId['source-repos'].getValue(project)).toBe('2');
    expect(byId['destinations'].getValue(project)).toBe('1');
  });
});
