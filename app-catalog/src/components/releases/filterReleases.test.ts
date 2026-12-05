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

import { describe, expect, it } from 'vitest';
import { filterReleases } from './filterReleases';

const releases = [
  { name: 'Nginx', namespace: 'default' },
  { name: 'nginx-ingress', namespace: 'ingress' },
  { name: 'redis', namespace: 'default' },
];

describe('filterReleases', () => {
  it('searches names without regard to case', () => {
    expect(filterReleases(releases, 'NGINX', '')).toEqual(releases.slice(0, 2));
  });

  it('combines name search with an exact namespace match', () => {
    expect(filterReleases(releases, 'nginx', 'ingress')).toEqual([releases[1]]);
  });

  it('shows all releases when filters are clear', () => {
    expect(filterReleases(releases, '', '')).toEqual(releases);
  });
});
