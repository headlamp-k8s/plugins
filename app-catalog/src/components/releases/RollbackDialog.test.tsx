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
import { describe, expect, it, vi } from 'vitest';
import { RollbackDialog } from './RollbackDialog';

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Dialog: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));

describe('RollbackDialog', () => {
  it('disables Revert when release history is empty or no version is selected', () => {
    const { rerender } = render(
      <RollbackDialog
        open
        releaseHistory={{ releases: [] }}
        revertVersion=""
        onVersionChange={vi.fn()}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect((screen.getByRole('button', { name: 'Revert' }) as HTMLButtonElement).disabled).toBe(
      true
    );

    rerender(
      <RollbackDialog
        open
        releaseHistory={{
          releases: [
            {
              version: 1,
              info: { last_deployed: '2026-01-01T00:00:00Z', description: 'Install complete' },
            },
          ],
        }}
        revertVersion="1"
        onVersionChange={vi.fn()}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect((screen.getByRole('button', { name: 'Revert' }) as HTMLButtonElement).disabled).toBe(
      false
    );
  });
});
