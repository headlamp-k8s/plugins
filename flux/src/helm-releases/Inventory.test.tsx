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

import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { HelmInventory } from './Inventory';

const mockUseList = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      Secret: {
        useList: (...args: unknown[]) => mockUseList(...args),
      },
    },
  },
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  Table: ({ data }: { data: unknown[] }) => (
    <div data-testid="inventory-table" data-count={data.length} />
  ),
}));

vi.mock('../common/Table', () => ({
  default: ({ data }: { data: unknown[] }) => (
    <div data-testid="inventory-table" data-count={data.length} />
  ),
}));

vi.mock('../helpers', () => ({
  inventoryNameLink: (item: { metadata?: { name?: string } }) => <span>{item.metadata?.name}</span>,
}));

describe('HelmInventory', () => {
  it('renders an error alert when secret release data is malformed', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const invalidBase64 = btoa(btoa('not-valid-gzip-data'));

    mockUseList.mockReturnValue([
      [
        {
          metadata: { name: 'sh.helm.release.v1.my-chart.v1' },
          data: { release: invalidBase64 },
        },
      ],
    ]);

    render(<HelmInventory namespace="default" name="my-chart" />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    consoleErrorSpy.mockRestore();
  });

  it('does not throw or update state when unmounted before decompression finishes', () => {
    mockUseList.mockReturnValue([
      [
        {
          metadata: { name: 'sh.helm.release.v1.my-chart.v1' },
          data: { release: btoa(btoa('pending-data')) },
        },
      ],
    ]);

    const { unmount } = render(<HelmInventory namespace="default" name="my-chart" />);
    expect(() => unmount()).not.toThrow();
  });
});
