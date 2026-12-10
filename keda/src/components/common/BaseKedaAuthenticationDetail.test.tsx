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

import { render, screen } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BaseKedaAuthenticationDetail } from './CommonComponents';

/** The props of Headlamp's `Link` that the test records. */
type LinkProps = { routeName: string; params: Record<string, string> };

const links = vi.hoisted(() => [] as LinkProps[]);
const spec = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { ResourceClasses: { Secret: { kind: 'Secret' }, ConfigMap: { kind: 'ConfigMap' } } },
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: ({ routeName, params, children }: LinkProps & { children?: React.ReactNode }) => {
    links.push({ routeName, params });
    return <span data-testid="link">{children}</span>;
  },
  NameValueTable: ({ rows }: { rows: { name: string; value: React.ReactNode }[] }) => (
    <dl>
      {rows.map(row => (
        <div key={row.name}>
          <dt>{row.name}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  ),
  SectionBox: ({ children }: { children?: React.ReactNode }) => <section>{children}</section>,
  // Render the extra sections for the item the test provides, the way DetailsGrid would.
  DetailsGrid: ({
    extraSections,
  }: {
    extraSections: (item: unknown) => ({ section: React.ReactNode } | false | null)[];
  }) => (
    <>
      {extraSections({ metadata: {}, spec: spec.current }).map((section, i) =>
        section ? <div key={i}>{section.section}</div> : null
      )}
    </>
  ),
}));

vi.mock('../../hooks/useKedaInstalled', () => ({
  useKedaInstalled: () => ({ isKedaInstalled: true, isKedaCheckLoading: false }),
}));

vi.mock('../../resources/triggerAuthentication', () => ({
  TriggerAuthentication: { kind: 'TriggerAuthentication', isNamespaced: true },
}));
vi.mock('../../resources/clusterTriggerAuthentication', () => ({
  ClusterTriggerAuthentication: { kind: 'ClusterTriggerAuthentication', isNamespaced: false },
}));
vi.mock('../../resources/scaledobject', () => ({ ScaledObject: {} }));
vi.mock('../../resources/scaledjob', () => ({ ScaledJob: {} }));

import { ClusterTriggerAuthentication } from '../../resources/clusterTriggerAuthentication';
import { TriggerAuthentication } from '../../resources/triggerAuthentication';

const secretTargetRef = [{ parameter: 'password', name: 'db-secret', key: 'pass' }];
const configMapTargetRef = [{ parameter: 'host', name: 'db-config', key: 'host' }];

beforeEach(() => {
  links.length = 0;
  spec.current = { secretTargetRef, configMapTargetRef };
});

describe('BaseKedaAuthenticationDetail', () => {
  it('links secretTargetRef to a Secret and configMapTargetRef to a ConfigMap', () => {
    render(
      <BaseKedaAuthenticationDetail
        resourceType={TriggerAuthentication as any}
        namespace="team-a"
        name="auth"
      />
    );

    expect(links).toEqual([
      { routeName: 'Secret', params: { name: 'db-secret', namespace: 'team-a' } },
      { routeName: 'ConfigMap', params: { name: 'db-config', namespace: 'team-a' } },
    ]);
  });

  it('shows the names of a ClusterTriggerAuthentication as plain text', () => {
    render(
      <BaseKedaAuthenticationDetail
        resourceType={ClusterTriggerAuthentication as any}
        name="auth"
      />
    );

    expect(links).toEqual([]);
    expect(screen.queryByText('db-secret')).not.toBeNull();
    expect(screen.queryByText('db-config')).not.toBeNull();
  });

  it('ignores a namespace passed for a cluster-scoped authentication', () => {
    render(
      <BaseKedaAuthenticationDetail
        resourceType={ClusterTriggerAuthentication as any}
        namespace="team-a"
        name="auth"
      />
    );

    expect(links).toEqual([]);
  });

  it('does not link a target ref list under any other spec key', () => {
    spec.current = {
      env: [{ parameter: 'p', name: 'ENV_NAME', key: 'k' }],
      other: [{ parameter: 'p', name: 'x', key: 'k' }],
    };
    render(
      <BaseKedaAuthenticationDetail
        resourceType={TriggerAuthentication as any}
        namespace="team-a"
        name="auth"
      />
    );

    expect(links).toEqual([]);
    expect(screen.queryByText('ENV_NAME')).not.toBeNull();
  });

  it('falls back to the generic rendering for malformed target refs', () => {
    spec.current = { secretTargetRef: [{ parameter: 'p', name: 'no-key' }] };
    render(
      <BaseKedaAuthenticationDetail
        resourceType={TriggerAuthentication as any}
        namespace="team-a"
        name="auth"
      />
    );

    expect(links).toEqual([]);
    expect(screen.queryByText('no-key')).not.toBeNull();
  });

  it('renders other spec keys as before', () => {
    spec.current = {
      podIdentity: { provider: 'azure-workload', identityId: 'abc' },
      hashiCorpVault: {
        address: 'https://vault',
        secrets: [{ parameter: 'p', path: '/x', key: 'k' }],
      },
    };
    render(
      <BaseKedaAuthenticationDetail
        resourceType={TriggerAuthentication as any}
        namespace="team-a"
        name="auth"
      />
    );

    expect(links).toEqual([]);
    expect(screen.queryByText('azure-workload')).not.toBeNull();
    expect(screen.queryByText('https://vault')).not.toBeNull();
    expect(screen.queryByText('/x')).not.toBeNull();
  });
});
