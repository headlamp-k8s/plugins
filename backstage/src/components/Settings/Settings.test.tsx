/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import hostStore from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({
  value: undefined as unknown,
  hidden: false,
  disabled: false,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    K8s: { ...actual.K8s, useClustersConf: () => ({ production: {} }) },
    Settings: {
      get: () => admin.value,
      isHidden: () => admin.hidden,
      isDisabled: () => admin.disabled,
      validateForPlugin: () => ({ valid: true, settings: {}, errors: [] }),
    },
  };
});

import { Settings } from './Settings';

function renderSettings(
  data: Record<string, { backstageUrl?: string }> = {
    production: { backstageUrl: 'https://user.example.com' },
  }
) {
  return render(
    <Provider store={hostStore}>
      <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
        <Settings data={data} onDataChange={vi.fn()} />
      </ThemeProvider>
    </Provider>
  );
}

describe('Backstage managed settings UI', () => {
  beforeEach(() => {
    admin.value = undefined;
    admin.hidden = false;
    admin.disabled = false;
  });

  it('shows an effective administrator URL as disabled', async () => {
    admin.value = { backstageUrl: 'https://admin.example.com' };
    admin.disabled = true;
    renderSettings();

    const input = await screen.findByRole('textbox');
    expect(input).toHaveProperty('value', 'https://admin.example.com');
    expect(input).toHaveProperty('disabled', true);
  });

  it('shows and validates an editable administrator default without a user draft', async () => {
    admin.value = { backstageUrl: 'https://default.example.com' };
    renderSettings({});

    const input = await screen.findByRole('textbox');
    expect(input).toHaveProperty('value', 'https://default.example.com');
    expect(input).toHaveProperty('disabled', false);
    expect(input.getAttribute('aria-invalid')).toBe('false');
  });

  it('omits hidden cluster settings without showing the stale user URL', () => {
    admin.hidden = true;
    renderSettings();

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByDisplayValue('https://user.example.com')).toBeNull();
  });

  it('keeps unmanaged draft edits instead of resetting to persisted effective data', () => {
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings
            data={{ production: { backstageUrl: 'https://user.example.com' } }}
            onDataChange={onDataChange}
          />
        </ThemeProvider>
      </Provider>
    );

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'https://draft.example.com' },
    });
    expect(onDataChange).toHaveBeenCalledWith({
      production: { backstageUrl: 'https://draft.example.com' },
    });
  });
});
