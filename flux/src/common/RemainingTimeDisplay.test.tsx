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

import { KubeObject } from '@kinvolk/headlamp-plugin/lib/lib/k8s/cluster';
import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatRemainingTime } from './remainingTime';
import RemainingTimeDisplay from './RemainingTimeDisplay';

// Icon loads its data on a timer of its own, which would be counted below.
vi.mock('@iconify/react', async importOriginal => ({
  ...(await importOriginal<typeof import('@iconify/react')>()),
  Icon: () => null,
}));

describe('formatRemainingTime', () => {
  const now = 1700000000000;

  it('formats a seconds-scale future time', () => {
    expect(formatRemainingTime(now + 45 * 1000, now)).toBe('45s');
  });

  it('formats a minute-scale future time', () => {
    expect(formatRemainingTime(now + 5 * 60 * 1000, now)).toBe('5m');
  });
});

describe('RemainingTimeDisplay', () => {
  const now = new Date('2026-01-01T00:00:00Z');

  function makeItem(interval: string) {
    return {
      jsonData: {
        spec: { interval },
        status: {
          conditions: [{ type: 'Ready', status: 'True', lastTransitionTime: now.toISOString() }],
        },
      },
    } as unknown as KubeObject;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('clears the pending timer on unmount', () => {
    const { unmount } = render(<RemainingTimeDisplay item={makeItem('2h')} />);
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps a single timer when the item changes', () => {
    const { rerender } = render(<RemainingTimeDisplay item={makeItem('2h')} />);
    rerender(<RemainingTimeDisplay item={makeItem('10m')} />);

    expect(vi.getTimerCount()).toBe(1);
  });
});
