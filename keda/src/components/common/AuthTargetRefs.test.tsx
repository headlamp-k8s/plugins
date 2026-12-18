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
import { AuthTargetRefTables, getAuthTargetRefKind, isAuthTargetRef } from './AuthTargetRefs';

/** The props of Headlamp's `Link` that the test records. */
type LinkProps = { routeName: string; params: Record<string, string> };

const links = vi.hoisted(() => [] as LinkProps[]);

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { ResourceClasses: { Secret: { kind: 'Secret' }, ConfigMap: { kind: 'ConfigMap' } } },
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
          <dd data-testid={row.name}>{row.value}</dd>
        </div>
      ))}
    </dl>
  ),
}));

beforeEach(() => {
  links.length = 0;
});

describe('getAuthTargetRefKind', () => {
  it('maps the target ref keys to the kind they refer to', () => {
    expect(getAuthTargetRefKind('secretTargetRef')).toBe('Secret');
    expect(getAuthTargetRefKind('configMapTargetRef')).toBe('ConfigMap');
  });

  it('returns nothing for any other key, including inherited object properties', () => {
    expect(getAuthTargetRefKind('env')).toBeUndefined();
    expect(getAuthTargetRefKind('podIdentity')).toBeUndefined();
    expect(getAuthTargetRefKind('constructor')).toBeUndefined();
    expect(getAuthTargetRefKind('toString')).toBeUndefined();
  });
});

describe('isAuthTargetRef', () => {
  it('accepts an object with a string parameter, name and key', () => {
    expect(isAuthTargetRef({ parameter: 'p', name: 'n', key: 'k' })).toBe(true);
  });

  it('rejects other shapes', () => {
    expect(isAuthTargetRef(null)).toBe(false);
    expect(isAuthTargetRef('x')).toBe(false);
    expect(isAuthTargetRef({ parameter: 'p', name: 'n' })).toBe(false);
    expect(isAuthTargetRef({ parameter: 'p', key: 'k' })).toBe(false);
    expect(isAuthTargetRef({ name: 'n', key: 'k' })).toBe(false);
    expect(isAuthTargetRef({ parameter: 'p', name: 1, key: 'k' })).toBe(false);
  });
});

describe('AuthTargetRefTables', () => {
  const refs = [
    { parameter: 'username', name: 'my-object', key: 'user' },
    { parameter: 'password', name: 'other-object', key: 'pass' },
  ];

  it('links a Secret reference to the Secret in the given namespace', () => {
    render(<AuthTargetRefTables refs={refs} kind="Secret" namespace="team-a" />);

    expect(links).toEqual([
      { routeName: 'Secret', params: { name: 'my-object', namespace: 'team-a' } },
      { routeName: 'Secret', params: { name: 'other-object', namespace: 'team-a' } },
    ]);
  });

  it('links a ConfigMap reference to the ConfigMap, not to a Secret', () => {
    render(<AuthTargetRefTables refs={refs} kind="ConfigMap" namespace="team-a" />);

    expect(links).toEqual([
      { routeName: 'ConfigMap', params: { name: 'my-object', namespace: 'team-a' } },
      { routeName: 'ConfigMap', params: { name: 'other-object', namespace: 'team-a' } },
    ]);
  });

  it('shows the parameter, name and key of every reference', () => {
    render(<AuthTargetRefTables refs={refs} kind="Secret" namespace="team-a" />);

    expect(screen.getAllByTestId('parameter').map(e => e.textContent)).toEqual([
      'username',
      'password',
    ]);
    expect(screen.getAllByTestId('name').map(e => e.textContent)).toEqual([
      'my-object',
      'other-object',
    ]);
    expect(screen.getAllByTestId('key').map(e => e.textContent)).toEqual(['user', 'pass']);
  });

  it.each(['Secret', 'ConfigMap'] as const)(
    'shows the name of a %s reference as plain text without a namespace',
    kind => {
      render(<AuthTargetRefTables refs={refs} kind={kind} />);

      expect(links).toEqual([]);
      expect(screen.queryAllByTestId('link')).toHaveLength(0);
      expect(screen.getAllByTestId('name').map(e => e.textContent)).toEqual([
        'my-object',
        'other-object',
      ]);
    }
  );

  it('renders nothing for an empty list', () => {
    const { container } = render(<AuthTargetRefTables refs={[]} kind="Secret" namespace="a" />);

    expect(container.childNodes).toHaveLength(0);
  });
});
