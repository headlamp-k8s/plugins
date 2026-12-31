/*
 * Copyright 2026 The Kubernetes Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import hostStore from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({
  value: undefined as unknown,
  hidden: false,
  disabled: false,
  hiddenKeys: new Set<string>(),
  disabledKeys: new Set<string>(),
  clusters: { production: {} } as Record<string, object>,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => {
  const actual = await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>();
  return {
    ...actual,
    K8s: { ...actual.K8s, useClustersConf: () => admin.clusters },
    Settings: {
      get: () => admin.value,
      isHidden: (_plugin: string, key: string, ...nested: string[]) =>
        admin.hidden || admin.hiddenKeys.has([key, ...nested].join('.')),
      isDisabled: (_plugin: string, key: string, ...nested: string[]) =>
        admin.disabled || admin.disabledKeys.has([key, ...nested].join('.')),
      validateForPlugin: () => ({ valid: true, settings: {}, errors: [] }),
    },
  };
});

import { Settings } from './Settings';

afterEach(cleanup);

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
    admin.hiddenKeys.clear();
    admin.disabledKeys.clear();
    admin.clusters = { production: {} };
  });

  it('shows an effective administrator URL as disabled', async () => {
    admin.value = { backstageUrl: 'https://admin.example.com' };
    admin.disabled = true;
    renderSettings();

    const input = await screen.findByRole('textbox');
    expect(input).toHaveProperty('value', 'https://admin.example.com');
    expect(input).toHaveProperty('disabled', true);
  });

  it('validates the effective URL when a cluster is disabled', async () => {
    admin.value = { backstageUrl: 'https://admin.example.com' };
    admin.disabled = true;
    renderSettings({ production: { backstageUrl: 'not-a-url' } });

    const input = await screen.findByRole('textbox');
    expect(input).toHaveProperty('value', 'https://admin.example.com');
    expect(input.getAttribute('aria-invalid')).toBe('false');
  });

  it('applies field-level URL policy to value, visibility, and editability', () => {
    admin.value = { backstageUrl: 'https://admin.example.com' };
    admin.disabledKeys.add('production.backstageUrl');
    const disabled = renderSettings();
    expect(screen.getByRole('textbox')).toHaveProperty('value', 'https://admin.example.com');
    expect(screen.getByRole('textbox')).toHaveProperty('disabled', true);
    disabled.unmount();

    admin.hiddenKeys.add('production.backstageUrl');
    renderSettings();
    expect(screen.queryByRole('textbox')).toBeNull();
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

  it('keeps an explicit cleared draft instead of reviving the persisted URL', () => {
    admin.value = { backstageUrl: 'https://default.example.com' };
    const onDataChange = vi.fn();
    const view = render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings
            data={{ production: { backstageUrl: 'https://user.example.com' } }}
            onDataChange={onDataChange}
          />
        </ThemeProvider>
      </Provider>
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    expect(onDataChange).toHaveBeenCalledWith({ production: {} });

    view.rerender(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings data={onDataChange.mock.calls.at(-1)?.[0]} onDataChange={onDataChange} />
        </ThemeProvider>
      </Provider>
    );
    expect(screen.getByRole('textbox')).toHaveProperty('value', '');
  });

  it('does not save an empty URL, so the administrator default applies again', () => {
    const onDataChange = vi.fn();
    render(
      <Provider store={hostStore}>
        <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
          <Settings
            data={{
              production: { backstageUrl: 'https://user.example.com' },
              staging: { backstageUrl: 'https://staging.example.com' },
            }}
            onDataChange={onDataChange}
          />
        </ThemeProvider>
      </Provider>
    );

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    const saved = onDataChange.mock.calls.at(-1)?.[0];
    expect(saved).toEqual({
      production: {},
      staging: { backstageUrl: 'https://staging.example.com' },
    });
    expect(Object.values(saved).some(config => (config as any).backstageUrl === '')).toBe(false);
  });

  it('shows the administrator default after a cleared URL was saved', async () => {
    admin.value = { backstageUrl: 'https://default.example.com' };
    renderSettings({ production: {} });

    expect(await screen.findByRole('textbox')).toHaveProperty(
      'value',
      'https://default.example.com'
    );
  });

  it.each([
    ['an empty URL', { production: { backstageUrl: '' } }],
    ['an empty entry', { production: {} }],
    ['no entry', {}],
  ])('does not mark a cluster with %s as configured', async (_label, data) => {
    renderSettings(data);

    fireEvent.mouseDown(await screen.findByRole('combobox'));
    expect((await screen.findByRole('option')).textContent).toBe('production');
  });

  it.each([
    ['an inherited administrator URL', {}, ['✓ production', '✓ staging']],
    [
      'a user URL on the second cluster only',
      { staging: { backstageUrl: 'https://staging.example.com' } },
      ['production', '✓ staging'],
    ],
  ])('marks clusters the same whichever one is selected, with %s', async (_label, data, marks) => {
    admin.clusters = { production: {}, staging: {} };
    if (Object.keys(data).length === 0) {
      admin.value = { backstageUrl: 'https://default.example.com' };
    }
    renderSettings(data);

    fireEvent.mouseDown(await screen.findByRole('combobox'));
    let options = await screen.findAllByRole('option');
    expect(options.map(option => option.textContent)).toEqual(marks);

    fireEvent.click(options[1]);
    fireEvent.mouseDown(await screen.findByRole('combobox'));
    options = await screen.findAllByRole('option');
    expect(options.map(option => option.textContent)).toEqual(marks);
  });

  it('marks a cluster with a URL as configured', async () => {
    renderSettings();

    fireEvent.mouseDown(await screen.findByRole('combobox'));
    expect((await screen.findByRole('option')).textContent).toBe('✓ production');
  });
});
