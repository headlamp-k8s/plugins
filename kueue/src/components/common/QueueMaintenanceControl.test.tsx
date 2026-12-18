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

/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import QueueMaintenanceControl, { QueueResource } from './QueueMaintenanceControl';

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const { createElement } = await vi.importActual<typeof import('react')>('react');
  return {
    // Render the actions as if the user may patch the queue.
    AuthVisible: ({ children }: any) => children,
    SectionBox: ({ title, children }: any) => createElement('section', null, title, children),
  };
});

function makeQueue(patch: (body: unknown) => Promise<unknown>, stopPolicy = 'None') {
  return {
    metadata: { name: 'team-a', namespace: 'default' },
    stopPolicy,
    patch: vi.fn(patch),
  } as unknown as QueueResource & { patch: ReturnType<typeof vi.fn> };
}

const drainButton = () => screen.getByRole('button', { name: 'Drain Queue (HoldAndDrain)' });

describe('QueueMaintenanceControl drain dialog', () => {
  afterEach(cleanup);

  it('opens the confirmation without patching the queue', () => {
    const queue = makeQueue(async () => ({}));
    render(<QueueMaintenanceControl queue={queue} queueType="LocalQueue" />);

    fireEvent.click(drainButton());

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/set LocalQueue "team-a" to HoldAndDrain/)).toBeTruthy();
    expect(queue.patch).not.toHaveBeenCalled();
  });

  it('does not patch the queue when the drain is cancelled', async () => {
    const queue = makeQueue(async () => ({}));
    render(<QueueMaintenanceControl queue={queue} queueType="LocalQueue" />);

    fireEvent.click(drainButton());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(queue.patch).not.toHaveBeenCalled();
  });

  it('sends HoldAndDrain only after the drain is confirmed', async () => {
    const queue = makeQueue(async () => ({}));
    render(<QueueMaintenanceControl queue={queue} queueType="ClusterQueue" />);

    fireEvent.click(drainButton());
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Drain' }));

    await waitFor(() => expect(queue.patch).toHaveBeenCalledTimes(1));
    expect(queue.patch).toHaveBeenCalledWith({ spec: { stopPolicy: 'HoldAndDrain' } });
  });

  it('disables the actions while a stop policy change is pending', async () => {
    // The patch never settles, so the request stays pending.
    const queue = makeQueue(() => new Promise(() => {}));
    render(<QueueMaintenanceControl queue={queue} queueType="LocalQueue" />);

    fireEvent.click(screen.getByRole('button', { name: 'Pause Admissions (Hold)' }));

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Pause Admissions (Hold)' }) as HTMLButtonElement)
          .disabled
      ).toBe(true)
    );
    expect((drainButton() as HTMLButtonElement).disabled).toBe(true);
    expect(queue.patch).toHaveBeenCalledWith({ spec: { stopPolicy: 'Hold' } });
  });

  it('shows an error when the patch fails', async () => {
    const queue = makeQueue(async () => {
      throw new Error('forbidden: cannot patch localqueues');
    });
    render(<QueueMaintenanceControl queue={queue} queueType="LocalQueue" />);

    fireEvent.click(drainButton());
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Drain' }));

    expect(await screen.findByText('forbidden: cannot patch localqueues')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
