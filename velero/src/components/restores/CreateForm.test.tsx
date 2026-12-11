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

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RestoreCreateForm from './CreateForm';

afterEach(cleanup);

function renderForm(backupsLoaded: boolean, backupLookupFailed: boolean, backups: string[] = []) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(
    <RestoreCreateForm
      backups={backups}
      backupsLoaded={backupsLoaded}
      backupLookupFailed={backupLookupFailed}
      namespaces={[]}
      onSubmit={onSubmit}
      onCancel={() => {}}
    />
  );
  return onSubmit;
}

describe('Create Restore backup lookup', () => {
  it('explains a lookup failure and accepts a manually entered backup', async () => {
    const onSubmit = renderForm(false, true);

    expect(
      screen.getByText('Could not load backups. Enter the backup name manually.')
    ).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: /Restore Name/ }), {
      target: { value: 'restore-shop' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /Backup Source/ }), {
      target: { value: 'shop-backup' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Restore' }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'restore-shop', backupName: 'shop-backup' })
      );
    });
  });

  it('shows that the lookup is pending', () => {
    renderForm(false, false);
    expect(screen.getByText('Loading backups…')).toBeTruthy();
  });

  it('shows an empty result separately from a failed lookup', () => {
    renderForm(true, false);
    expect(screen.getByText('No restorable backups are available.')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /Backup Source/ })).toHaveProperty('disabled', true);
  });

  it('shows the backup picker when the lookup succeeds', () => {
    renderForm(true, false, ['shop-backup']);
    expect(screen.getByRole('combobox', { name: /Backup Source/ }).textContent).toBe('shop-backup');
  });
});
