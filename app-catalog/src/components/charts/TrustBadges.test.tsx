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

import { fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { getTrustAnnouncement, TrustBadges } from './TrustBadges';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('TrustBadges', () => {
  it('shows an accessible verified publisher badge', () => {
    render(<TrustBadges chart={{ repository: { verified_publisher: true } }} variant="details" />);

    const badge = screen.getByRole('img', { name: 'Verified Publisher' });
    expect(badge.tabIndex).toBe(0);
    expect(screen.getByText('Official chart metadata is not available.')).toBeTruthy();
    expect(screen.getByText('CNCF project metadata is not available.')).toBeTruthy();
  });

  it('keeps the tooltip hoverable', async () => {
    render(<TrustBadges chart={{ repository: { verified_publisher: true } }} variant="details" />);

    const badge = screen.getByRole('img', { name: 'Verified Publisher' });
    fireEvent.mouseOver(badge);
    const tooltip = await screen.findByRole('tooltip');
    fireEvent.mouseOut(badge);
    fireEvent.mouseOver(tooltip);

    expect(screen.getByRole('tooltip').textContent).toBe('Verified Publisher');
  });

  it('builds a concise localized announcement for the resolved trust state', () => {
    expect(
      getTrustAnnouncement(
        {
          cncf: true,
          repository: { official: true, verified_publisher: false },
        },
        key => key
      )
    ).toBe('Publisher is not marked as verified. Official Chart CNCF Project');
  });

  it('shows combined CNCF and official metadata badges', () => {
    render(
      <TrustBadges
        chart={{ cncf: true, repository: { official: true, verified_publisher: false } }}
        variant="details"
      />
    );

    expect(screen.getByRole('img', { name: 'CNCF Project' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Official Chart' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Verified Publisher' })).toBeNull();
    expect(screen.getByText('Publisher is not marked as verified.')).toBeTruthy();
  });

  it('explains when all trust metadata is unavailable', () => {
    render(<TrustBadges chart={{}} variant="details" />);

    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.getByText('Trust metadata is not available for this chart.')).toBeTruthy();
  });

  it('describes explicitly unmarked charts without implying missing metadata', () => {
    render(
      <TrustBadges
        chart={{
          cncf: false,
          official: false,
          repository: { cncf: false, official: false, verified_publisher: false },
        }}
        variant="details"
      />
    );

    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.getByText('Publisher is not marked as verified.')).toBeTruthy();
    expect(screen.getByText('Chart is not marked as official.')).toBeTruthy();
    expect(screen.getByText('Chart is not marked as a CNCF project.')).toBeTruthy();
    expect(screen.queryByText(/metadata is not available/)).toBeNull();
  });

  it('shows a badge when either the package or its repository is marked', () => {
    render(
      <TrustBadges
        chart={{
          cncf: false,
          official: false,
          repository: { cncf: true, official: true, verified_publisher: true },
        }}
        variant="details"
      />
    );

    expect(screen.getByRole('img', { name: 'CNCF Project' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Official Chart' })).toBeTruthy();
    expect(screen.queryByText(/not marked/)).toBeNull();
  });

  it('distinguishes explicit unmarked status from partial missing metadata', () => {
    render(
      <TrustBadges
        chart={{ official: true, repository: { verified_publisher: false } }}
        variant="details"
      />
    );

    expect(screen.getByRole('img', { name: 'Official Chart' })).toBeTruthy();
    expect(screen.getByText('Publisher is not marked as verified.')).toBeTruthy();
    expect(screen.getByText('CNCF project metadata is not available.')).toBeTruthy();
  });

  it('renders a neutral state for older charts without repository metadata', () => {
    render(<TrustBadges chart={{}} variant="details" />);

    expect(screen.getByLabelText('Chart trust information')).toBeTruthy();
    expect(screen.getByText('Trust metadata is not available for this chart.')).toBeTruthy();
  });

  it('keeps cards visually neutral when trust metadata is absent', () => {
    const { container } = render(<TrustBadges chart={{}} />);

    expect(container.childElementCount).toBe(0);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.queryByText('Trust metadata is not available for this chart.')).toBeNull();
  });

  it('keeps card badges out of the tab order', () => {
    render(<TrustBadges chart={{ cncf: true, repository: { verified_publisher: true } }} />);

    const badges = screen.getAllByRole('img');
    expect(badges).toHaveLength(2);
    for (const badge of badges) {
      expect(badge.hasAttribute('tabindex')).toBe(false);
    }
  });

  it.each([
    {
      name: 'all badges',
      chart: { cncf: true, official: true, repository: { verified_publisher: true } },
    },
    {
      name: 'no badges',
      chart: { repository: { verified_publisher: false } },
    },
    {
      name: 'verified only',
      chart: { repository: { verified_publisher: true } },
    },
  ])('has no axe violations for the $name state', async ({ chart }) => {
    const { container } = render(<TrustBadges chart={chart} variant="details" />);
    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });

    expect(results.violations).toEqual([]);
  });
});
