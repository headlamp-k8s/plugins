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

import { createTheme, ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runAxe } from '../../../testing/runAxe';
import YamlDisplay from './YamlDisplay';
import { deploymentYaml, deploymentYamlArgs, invalidYamlArgs } from './YamlDisplay.stories';

const editorProps = vi.hoisted(() => vi.fn());
const editorInstance = vi.hoisted(() => ({ layout: vi.fn() }));

vi.mock('@monaco-editor/react', () => ({
  default: (props: Record<string, unknown>) => {
    editorProps(props);
    return <pre data-testid="yaml-editor">{String(props.value ?? '')}</pre>;
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options
        ? key.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(options[name] ?? ''))
        : key,
  }),
}));

vi.mock('@iconify/react', () => ({
  Icon: ({ icon, ...props }: { icon: string; 'aria-hidden'?: boolean | 'true' | 'false' }) => (
    <span data-icon={icon} {...props} />
  ),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('formats YAML, displays metadata, opens the editor, and passes axe', async () => {
  const onOpenInEditor = vi.fn();
  render(
    <main>
      <YamlDisplay {...deploymentYamlArgs} onOpenInEditor={onOpenInEditor} />
    </main>
  );
  const formatted = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: nginx-deployment
spec:
  replicas: 3`;

  expect(screen.getByText('Deployment: nginx-deployment')).toBeTruthy();
  expect(screen.getByTestId('yaml-editor').textContent).toBe(formatted);
  expect(screen.getByRole('region', { name: 'YAML preview for Deployment' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open In Editor' }));
  expect(onOpenInEditor).toHaveBeenCalledWith(formatted, 'Deployment', 'Apply Deployment');
  await expect(runAxe()).resolves.toEqual([]);
});

it('uses the latest callback after rerender', () => {
  const first = vi.fn();
  const second = vi.fn();
  const { rerender } = render(<YamlDisplay yaml={deploymentYaml} onOpenInEditor={first} />);
  rerender(<YamlDisplay yaml={deploymentYaml} onOpenInEditor={second} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open In Editor' }));
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledWith(expect.any(String), 'Deployment', 'Apply Deployment');
});

it('renders translated fallback metadata and hides an unavailable action', () => {
  render(<YamlDisplay {...invalidYamlArgs} />);
  expect(screen.getByText('Resource')).toBeTruthy();
  expect(screen.getByRole('region', { name: 'YAML preview for Resource' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Open In Editor' })).toBeNull();
});

it('selects the editor theme from MUI mode', () => {
  const { rerender } = render(<YamlDisplay {...deploymentYamlArgs} />);
  expect(editorProps).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'light' }));
  rerender(
    <ThemeProvider theme={createTheme({ palette: { mode: 'dark' } })}>
      <YamlDisplay {...deploymentYamlArgs} />
    </ThemeProvider>
  );
  expect(editorProps).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'vs-dark' }));
});

it('removes decorative horizontal separators without changing YAML indentation', () => {
  render(
    <YamlDisplay
      yaml={`────
  apiVersion: v1
  kind: ConfigMap
────`}
    />
  );
  expect(screen.getByTestId('yaml-editor').textContent).toBe('apiVersion: v1\nkind: ConfigMap');
});

it('lays out Monaco on resize and cleans timers and observers', () => {
  vi.useFakeTimers();
  const observe = vi.fn();
  const disconnect = vi.fn();
  let resize: () => void = () => undefined;
  class MockResizeObserver {
    constructor(callback: () => void) {
      resize = callback;
    }
    observe = observe;
    disconnect = disconnect;
  }
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  const { unmount } = render(<YamlDisplay {...deploymentYamlArgs} />);
  const mount = editorProps.mock.lastCall?.[0].onMount as (editor: typeof editorInstance) => void;
  act(() => mount(editorInstance));
  Object.defineProperty(screen.getByRole('region'), 'offsetWidth', {
    configurable: true,
    value: 120,
  });

  act(() => resize());
  act(() => resize());
  expect(editorInstance.layout).toHaveBeenCalledWith({ width: 0, height: 250 });
  act(() => vi.advanceTimersByTime(100));
  expect(editorInstance.layout).toHaveBeenCalledWith({ width: 100, height: 250 });
  expect(observe).toHaveBeenCalled();
  unmount();
  expect(disconnect).toHaveBeenCalled();
});

it('renders without ResizeObserver support', () => {
  vi.stubGlobal('ResizeObserver', undefined);
  expect(() => render(<YamlDisplay {...deploymentYamlArgs} />)).not.toThrow();
  const mount = editorProps.mock.lastCall?.[0].onMount as (editor: typeof editorInstance) => void;
  expect(() => act(() => mount(editorInstance))).not.toThrow();
});

it('copies formatted YAML to clipboard with feedback', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });

  render(<YamlDisplay {...deploymentYamlArgs} />);

  const copyButton = screen.getByRole('button', { name: 'Copy YAML' });
  expect(copyButton).toBeTruthy();

  await act(async () => {
    fireEvent.click(copyButton);
  });

  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('name: nginx-deployment'));
  expect(screen.getByRole('button', { name: 'Copied!' })).toBeTruthy();
});

it('falls back to execCommand when clipboard writeText rejects', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('Permission denied')) },
    configurable: true,
  });
  const execSpy = vi.fn().mockReturnValue(true);
  document.execCommand = execSpy;

  render(<YamlDisplay {...deploymentYamlArgs} />);

  const copyButton = screen.getByRole('button', { name: 'Copy YAML' });
  await act(async () => {
    fireEvent.click(copyButton);
  });

  expect(execSpy).toHaveBeenCalledWith('copy');
  expect(screen.getByRole('button', { name: 'Copied!' })).toBeTruthy();
  delete (document as any).execCommand;
});

it('does not show copied feedback and cleans up textarea when execCommand returns false', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('Permission denied')) },
    configurable: true,
  });
  const execSpy = vi.fn().mockReturnValue(false);
  document.execCommand = execSpy;

  render(<YamlDisplay {...deploymentYamlArgs} />);

  const copyButton = screen.getByRole('button', { name: 'Copy YAML' });
  await act(async () => {
    fireEvent.click(copyButton);
  });

  expect(execSpy).toHaveBeenCalledWith('copy');
  expect(screen.queryByRole('button', { name: 'Copied!' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Copy YAML' })).toBeTruthy();
  expect(document.querySelector('textarea')).toBeNull();
  delete (document as any).execCommand;
});

it('resets copied feedback immediately when formatted YAML changes', async () => {
  const writeTextSpy = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: writeTextSpy },
    configurable: true,
  });

  const { rerender } = render(
    <YamlDisplay yaml={'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: initial'} />
  );

  const copyButton = screen.getByRole('button', { name: 'Copy YAML' });
  await act(async () => {
    fireEvent.click(copyButton);
  });

  expect(screen.getByRole('button', { name: 'Copied!' })).toBeTruthy();

  rerender(<YamlDisplay yaml={'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: updated'} />);
  expect(screen.queryByRole('button', { name: 'Copied!' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Copy YAML' })).toBeTruthy();
});

it('allows header and action group to wrap with normal whitespace in narrow containers', async () => {
  const onOpenInEditor = vi.fn();
  const { container } = render(
    <main style={{ width: 300 }}>
      <YamlDisplay {...deploymentYamlArgs} onOpenInEditor={onOpenInEditor} />
    </main>
  );

  const copyBtn = screen.getByRole('button', { name: 'Copy YAML' });
  const openBtn = screen.getByRole('button', { name: 'Open In Editor' });
  expect(copyBtn).toBeTruthy();
  expect(openBtn).toBeTruthy();

  // Verify header container has flex-wrap and normal whitespace
  const header = container.querySelector('.MuiPaper-root > .MuiBox-root') as HTMLElement;
  expect(header).toBeTruthy();
  expect(window.getComputedStyle(header).whiteSpace).toBe('normal');

  fireEvent.click(openBtn);
  expect(onOpenInEditor).toHaveBeenCalled();

  await expect(runAxe()).resolves.toEqual([]);
});
