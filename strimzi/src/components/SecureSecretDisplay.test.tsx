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

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SecureSecretDisplay } from './SecureSecretDisplay';

function renderDialog(onClose = vi.fn()) {
  render(
    <SecureSecretDisplay
      isOpen
      secretValue="would-be-secret"
      secretType="password"
      resourceName="default/app-producer"
      onClose={onClose}
    />
  );
  return onClose;
}

describe('SecureSecretDisplay', () => {
  afterEach(cleanup);

  it('exposes the warning as a named modal dialog that holds focus', () => {
    renderDialog();

    const dialog = screen.getByRole('dialog', { name: /Security Warning/ });
    // MUI puts focus on the dialog's container, so check the whole modal.
    expect(dialog.closest('.MuiDialog-root')?.contains(document.activeElement)).toBe(true);
    expect(screen.queryByDisplayValue('would-be-secret')).toBeNull();
  });

  it('closes on Escape before and after the secret is revealed', () => {
    const onClose = renderDialog();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'I Understand, Show Secret' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: /Sensitive Credentials/ }), {
      key: 'Escape',
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('labels the field that shows the secret', () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'I Understand, Show Secret' }));

    expect((screen.getByLabelText('Password') as HTMLTextAreaElement).value).toBe(
      'would-be-secret'
    );
  });
});
