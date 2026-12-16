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

import { getArgoCDApplicationChartConfigs } from './ArgoCDApplicationChart';

describe('Argo CD Application chart configuration', () => {
  test('creates the three Application-specific charts', () => {
    const configs = getArgoCDApplicationChartConfigs('argocd', 'guestbook');

    expect(configs.map(config => config.key)).toEqual([
      'sync-activity',
      'sync-duration',
      'orphaned-resources',
    ]);
    expect(configs[0].queries.query).toContain('argocd_app_sync_total');
    expect(configs[1].queries.query).toContain('argocd_app_sync_duration_seconds_total');
    expect(configs[1].queries.query).toContain('argocd_app_sync_total');
    expect(configs[1].queries.query).not.toContain('argocd_app_sync_duration_seconds_sum');
    expect(configs[1].queries.query).not.toContain('argocd_app_sync_duration_seconds_count');
    expect(configs[2].queries.query).toContain('argocd_app_orphaned_resources_count');
  });

  test('escapes Application labels before embedding them in PromQL', () => {
    const configs = getArgoCDApplicationChartConfigs('team"one', 'app\\name');

    expect(configs[0].queries.query).toContain('namespace="team\\"one"');
    expect(configs[0].queries.query).toContain('name="app\\\\name"');
  });
});
