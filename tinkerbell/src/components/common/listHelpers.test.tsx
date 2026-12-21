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
  booleanLabel,
  countLabel,
  EMPTY_VALUE,
  fallback,
  getFirstDefined,
  renderFallback,
  renderStatus,
} from './listHelpers';

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  StatusLabel: ({ status, children }: { status?: string; children: React.ReactNode }) => (
    <span data-testid="status-label" data-status={status ?? ''}>
      {children}
    </span>
  ),
}));

describe('listHelpers', () => {
  describe('fallback', () => {
    it('returns EMPTY_VALUE for undefined, null, and empty string', () => {
      expect(fallback(undefined)).toBe(EMPTY_VALUE);
      expect(fallback(null)).toBe(EMPTY_VALUE);
      expect(fallback('')).toBe(EMPTY_VALUE);
    });

    it('stringifies present values including 0 and false', () => {
      expect(fallback(0)).toBe('0');
      expect(fallback(false)).toBe('false');
      expect(fallback('ready')).toBe('ready');
    });
  });

  describe('booleanLabel', () => {
    it('formats booleans and undefined', () => {
      expect(booleanLabel(true)).toBe('Yes');
      expect(booleanLabel(false)).toBe('No');
      expect(booleanLabel(undefined)).toBe(EMPTY_VALUE);
    });
  });

  describe('countLabel', () => {
    it('returns EMPTY_VALUE when count is undefined', () => {
      expect(countLabel(undefined, 'task')).toBe(EMPTY_VALUE);
    });

    it('uses singular for 1 and plural otherwise', () => {
      expect(countLabel(0, 'task')).toBe('0 tasks');
      expect(countLabel(1, 'task')).toBe('1 task');
      expect(countLabel(3, 'task')).toBe('3 tasks');
    });

    it('supports custom plural nouns', () => {
      expect(countLabel(1, 'entry', 'entries')).toBe('1 entry');
      expect(countLabel(2, 'entry', 'entries')).toBe('2 entries');
    });
  });

  describe('getFirstDefined', () => {
    it('returns the first non-empty value', () => {
      expect(getFirstDefined(undefined, null as unknown as string, '', 'first', 'second')).toBe(
        'first'
      );
    });

    it('preserves falsy non-empty values like 0 and false', () => {
      expect(getFirstDefined<number | boolean>(undefined, 0, 1)).toBe(0);
      expect(getFirstDefined<boolean>(undefined, false, true)).toBe(false);
    });

    it('returns undefined when all candidates are empty', () => {
      expect(getFirstDefined(undefined, '')).toBeUndefined();
    });
  });

  describe('renderFallback', () => {
    it('renders EMPTY_VALUE for missing values and text for present values', () => {
      const { rerender } = render(renderFallback(undefined));
      expect(screen.getByText(EMPTY_VALUE)).toBeTruthy();

      rerender(renderFallback('worker-01'));
      expect(screen.getByText('worker-01')).toBeTruthy();
    });
  });

  describe('renderStatus', () => {
    it.each([
      ['Ready', 'success'],
      ['running', 'success'],
      ['Succeeded', 'success'],
      ['Completed', 'success'],
      ['On', 'success'],
      ['Failed', 'error'],
      ['error', 'error'],
      ['Timed Out', 'error'],
      ['Off', 'error'],
      ['Warning', 'warning'],
      ['disabled', 'warning'],
      ['Pending', ''],
      ['Unknown', ''],
      ['CustomState', ''],
    ])('maps %s to status "%s"', (value, expectedStatus) => {
      render(renderStatus(value));
      const el = screen.getByTestId('status-label');
      expect(el.getAttribute('data-status')).toBe(expectedStatus);
      expect(el.textContent).toBe(value);
    });

    it('renders EMPTY_VALUE with neutral status when value is missing', () => {
      render(renderStatus(undefined));
      const el = screen.getByTestId('status-label');
      expect(el.getAttribute('data-status')).toBe('');
      expect(el.textContent).toBe(EMPTY_VALUE);
    });
  });
});
