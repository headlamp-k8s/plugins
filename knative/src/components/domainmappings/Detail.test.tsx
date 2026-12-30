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

import { render } from '@testing-library/react';
import type React from 'react';
import { vi } from 'vitest';

/** One row of the page's details, as the test reads it. */
type InfoRow = {
  /** The row's heading. */
  name: string;
  /** The row's content. */
  value: React.ReactNode;
};

/** The props of the DomainMapping page's `KnativeResourceDetail` that the test records. */
type DetailProps = {
  /** The Knative component the page asks about before it renders. */
  component?: string;
  /** Builds the rows shown below the metadata, for the loaded DomainMapping. */
  extraInfo?: (domainMapping: unknown) => InfoRow[];
};

const detail = vi.hoisted(() => ({} as DetailProps));
const links = vi.hoisted(() => [] as { routeName?: string; name?: string; namespace?: string }[]);

vi.mock('../../resources/knative', () => ({ KnativeDomainMapping: {} }));

vi.mock('../common/KnativeResourceDetail', () => ({
  KnativeResourceDetail: (props: DetailProps) => {
    detail.component = props.component;
    detail.extraInfo = props.extraInfo;
    return null;
  },
}));

vi.mock('../common/ResourceListCells', () => ({
  TextValue: ({ value }: { value?: string }) => value ?? '-',
  NamespacedResourceLink: (props: { routeName?: string; name?: string; namespace?: string }) => {
    links.push(props);
    return props.name ?? '-';
  },
}));

import { DomainMappingDetail } from './Detail';

/**
 * Renders the content of a row.
 *
 * @param row - The row to render.
 * @returns The text the row shows.
 */
function textOf(row: InfoRow) {
  return render(<>{row.value}</>).container.textContent;
}

/**
 * Builds the rows for one DomainMapping.
 *
 * @param domainMapping - The DomainMapping the page loaded.
 * @returns The rows, by heading.
 */
function rowsFor(domainMapping: unknown) {
  render(<DomainMappingDetail />);
  const rows = detail.extraInfo!(domainMapping);
  return new Map(rows.map(row => [row.name, row]));
}

const mapping = {
  host: 'app.example.com',
  tlsSecretName: 'example-com-tls',
  readyUrl: 'https://app.example.com',
  cluster: 'kind-headlamp-lfx',
  spec: {
    ref: { name: 'my-ksvc', kind: 'Service', apiVersion: 'serving.knative.dev/v1' },
    tls: { secretName: 'example-com-tls' },
  },
  getNamespace: () => 'default',
};

describe('DomainMappingDetail', () => {
  beforeEach(() => {
    links.length = 0;
  });

  it('asks whether Serving, not Eventing, is installed', () => {
    render(<DomainMappingDetail />);
    expect(detail.component).toBe('serving');
  });

  it('shows the domain, the target, its kind and the resolved URL', () => {
    const rows = rowsFor(mapping);
    expect(textOf(rows.get('Domain')!)).toBe('app.example.com');
    expect(textOf(rows.get('Target')!)).toBe('my-ksvc');
    expect(textOf(rows.get('Target Kind')!)).toBe('Service (serving.knative.dev)');
    expect(textOf(rows.get('URL')!)).toBe('https://app.example.com');
  });

  it('shows the TLS secret the mapping names, which no other view does', () => {
    const rows = rowsFor(mapping);
    expect(textOf(rows.get('TLS Secret')!)).toBe('example-com-tls');
    expect(links).toContainEqual(
      expect.objectContaining({
        routeName: 'secret',
        name: 'example-com-tls',
        namespace: 'default',
      })
    );
  });

  it('links a Knative Service target to its page, in the ref namespace', () => {
    const rows = rowsFor({
      ...mapping,
      spec: {
        ref: {
          name: 'other',
          kind: 'Service',
          apiVersion: 'serving.knative.dev/v1',
          namespace: 'prod',
        },
      },
    });
    textOf(rows.get('Target')!);
    expect(links).toContainEqual(
      expect.objectContaining({ routeName: 'kserviceDetails', name: 'other', namespace: 'prod' })
    );
  });

  it('links a Kubernetes Service target to the Service page, not the Knative one', () => {
    // A DomainMapping may map a domain to a Kubernetes Service as well as a Knative one, and the
    // two are different resources that share a kind.
    const rows = rowsFor({
      ...mapping,
      spec: { ref: { name: 'plain-svc', kind: 'Service', apiVersion: 'v1' } },
    });
    expect(textOf(rows.get('Target Kind')!)).toBe('Service');
    textOf(rows.get('Target')!);
    expect(links).toContainEqual(
      expect.objectContaining({ routeName: 'service', name: 'plain-svc' })
    );
    expect(links.some(link => link.routeName === 'kserviceDetails')).toBe(false);
  });

  it('reads the group from a ref that names it instead of an apiVersion', () => {
    const knative = rowsFor({
      ...mapping,
      spec: { ref: { name: 'by-group', kind: 'Service', group: 'serving.knative.dev' } },
    });
    textOf(knative.get('Target')!);
    expect(links).toContainEqual(expect.objectContaining({ routeName: 'kserviceDetails' }));

    links.length = 0;
    const core = rowsFor({
      ...mapping,
      spec: { ref: { name: 'by-empty-group', kind: 'Service', group: '' } },
    });
    textOf(core.get('Target')!);
    expect(links).toContainEqual(expect.objectContaining({ routeName: 'service' }));
  });

  it('does not link a target it has no page for', () => {
    const route = rowsFor({
      ...mapping,
      spec: { ref: { name: 'a-route', kind: 'Route', apiVersion: 'serving.knative.dev/v1' } },
    });
    expect(textOf(route.get('Target')!)).toBe('a-route');

    const otherGroup = rowsFor({
      ...mapping,
      spec: { ref: { name: 'elsewhere', kind: 'Service', apiVersion: 'other.example/v1' } },
    });
    expect(textOf(otherGroup.get('Target')!)).toBe('elsewhere');

    const noGroup = rowsFor({ ...mapping, spec: { ref: { name: 'unsaid', kind: 'Service' } } });
    expect(textOf(noGroup.get('Target')!)).toBe('unsaid');

    expect(links.filter(link => link.routeName !== 'secret')).toEqual([]);
  });

  it('shows a placeholder when the mapping names no TLS secret', () => {
    const rows = rowsFor({ ...mapping, tlsSecretName: undefined, spec: { ref: { name: 'x' } } });
    expect(textOf(rows.get('TLS Secret')!)).toBe('-');
  });
});
