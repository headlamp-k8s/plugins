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
import { vi } from 'vitest';
import {
  booleanValue,
  maskSensitiveValues,
  recordToRows,
  renderRecordSection,
  renderTableSection,
  renderTextSection,
  renderUnknownValue,
  statusValue,
} from './detailHelpers';
import { EMPTY_VALUE } from './listHelpers';

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  StatusLabel: ({ status, children }: { status?: string; children: React.ReactNode }) => (
    <span data-testid="status-label" data-status={status ?? ''}>
      {children}
    </span>
  ),
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section data-testid="section-box" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  ),
  NameValueTable: ({ rows }: { rows: { name: string; value: React.ReactNode }[] }) => (
    <dl data-testid="name-value-table">
      {rows.map(row => (
        <div key={row.name}>
          <dt>{row.name}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  ),
  SimpleTable: ({ data }: { data: unknown[] }) => (
    <div data-testid="simple-table" data-count={data.length} />
  ),
}));

describe('detailHelpers', () => {
  describe('statusValue', () => {
    it('returns EMPTY_VALUE when value is missing', () => {
      expect(statusValue(undefined)).toBe(EMPTY_VALUE);
      expect(statusValue(null)).toBe(EMPTY_VALUE);
      expect(statusValue('')).toBe(EMPTY_VALUE);
    });

    it('renders a StatusLabel when value is present', () => {
      render(<>{statusValue('Running')}</>);
      const el = screen.getByTestId('status-label');
      expect(el.getAttribute('data-status')).toBe('success');
      expect(el.textContent).toBe('Running');
    });
  });

  describe('booleanValue', () => {
    it('delegates to booleanLabel', () => {
      expect(booleanValue(true)).toBe('Yes');
      expect(booleanValue(false)).toBe('No');
      expect(booleanValue(undefined)).toBe(EMPTY_VALUE);
    });
  });

  describe('maskSensitiveValues', () => {
    it('masks password, token, secret, and credential keys recursively', () => {
      const input = {
        username: 'admin',
        bmcPassword: 'p1',
        authToken: 't1',
        clientSecret: 's1',
        credentialRef: { name: 'bmc-creds' },
        nested: {
          api_token: 't2',
          host: '10.0.0.1',
        },
        items: [{ password: 'p2', id: 42 }],
      };

      expect(maskSensitiveValues(input)).toEqual({
        username: 'admin',
        bmcPassword: '******',
        authToken: '******',
        clientSecret: '******',
        credentialRef: '******',
        nested: {
          api_token: '******',
          host: '10.0.0.1',
        },
        items: [{ password: '******', id: 42 }],
      });
    });

    it('returns primitives and null unchanged', () => {
      expect(maskSensitiveValues('hello')).toBe('hello');
      expect(maskSensitiveValues(123)).toBe(123);
      expect(maskSensitiveValues(null)).toBeNull();
    });
  });

  describe('renderUnknownValue', () => {
    it('returns EMPTY_VALUE for undefined, null, and empty string', () => {
      expect(renderUnknownValue(undefined)).toBe(EMPTY_VALUE);
      expect(renderUnknownValue(null)).toBe(EMPTY_VALUE);
      expect(renderUnknownValue('')).toBe(EMPTY_VALUE);
    });

    it('stringifies primitives including 0 and false', () => {
      expect(renderUnknownValue(0)).toBe('0');
      expect(renderUnknownValue(false)).toBe('false');
      expect(renderUnknownValue('value')).toBe('value');
    });

    it('formats objects as masked JSON', () => {
      const rendered = renderUnknownValue({ host: '10.0.0.1', password: 'secret' });
      expect(JSON.parse(rendered)).toEqual({ host: '10.0.0.1', password: '******' });
    });
  });

  describe('recordToRows', () => {
    it('returns empty array when record is undefined', () => {
      expect(recordToRows(undefined)).toEqual([]);
    });

    it('converts record entries to NameValueTableRow items', () => {
      expect(recordToRows({ host: 'node-1', empty: '', password: 'pw' })).toEqual([
        { name: 'host', value: 'node-1' },
        { name: 'empty', value: EMPTY_VALUE },
        { name: 'password', value: 'pw' },
      ]);
    });
  });

  describe('section renderers', () => {
    it('renders fallback row in renderRecordSection when record is empty', () => {
      render(renderRecordSection('Metadata', undefined));
      expect(screen.getByText('Metadata')).toBeTruthy();
      expect(screen.getByText('Data')).toBeTruthy();
      expect(screen.getByText(EMPTY_VALUE)).toBeTruthy();
    });

    it('renders preformatted text or fallback in renderTextSection', () => {
      const { rerender } = render(renderTextSection('Template', undefined));
      expect(screen.getByText('Template')).toBeTruthy();
      expect(screen.getByText(EMPTY_VALUE)).toBeTruthy();

      rerender(renderTextSection('Template', 'version: "0.1"'));
      expect(screen.getByText('version: "0.1"')).toBeTruthy();
    });

    it('renders table rows or empty array in renderTableSection', () => {
      const { rerender } = render(
        renderTableSection(
          'Disks',
          [{ label: 'Device', getter: (r: { d: string }) => r.d }],
          undefined
        )
      );
      expect(screen.getByTestId('simple-table').getAttribute('data-count')).toBe('0');

      rerender(
        renderTableSection(
          'Disks',
          [{ label: 'Device', getter: (r: { d: string }) => r.d }],
          [{ d: '/dev/sda' }]
        )
      );
      expect(screen.getByTestId('simple-table').getAttribute('data-count')).toBe('1');
    });
  });
});
