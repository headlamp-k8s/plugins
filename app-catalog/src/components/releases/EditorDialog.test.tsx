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

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorDialog } from './EditorDialog';

const { mockFetchChart, mockUpgradeRelease, mockEnqueueSnackbar } = vi.hoisted(() => ({
  mockFetchChart: vi.fn(),
  mockUpgradeRelease: vi.fn(),
  mockEnqueueSnackbar: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values
        ? Object.entries(values).reduce(
            (message, [name, value]) => message.replace(`{{ ${name} }}`, String(value)),
            key
          )
        : key,
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div>{children}</div> : null,
  Loader: ({ title }: { title: string }) => <div>{title}</div>,
}));

// Monaco doesn't run in jsdom, and the values editor isn't what this test is about.
vi.mock('@monaco-editor/react', () => ({ default: () => <div>values editor</div> }));

vi.mock('../../api/releases', () => ({
  fetchChart: mockFetchChart,
  getActionStatus: vi.fn(),
  upgradeRelease: mockUpgradeRelease,
}));
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockEnqueueSnackbar }) }));

const release = {
  chart: { metadata: { name: 'nginx' }, values: { replicaCount: 1 } },
  config: {},
};

describe('release EditorDialog', () => {
  beforeEach(() => {
    mockFetchChart.mockReset().mockResolvedValue({
      charts: [{ name: 'example/nginx', version: '1.0.1' }],
    });
    mockUpgradeRelease.mockReset();
    mockEnqueueSnackbar.mockReset();
  });

  it('starts a fresh upgrade draft when another release is opened', async () => {
    const secondRelease = {
      chart: { metadata: { name: 'redis' }, values: { replicaCount: 2 } },
      config: { primary: true },
    };
    const dialog = (openEditor: boolean, isSecond = false) => (
      <EditorDialog
        openEditor={openEditor}
        handleEditor={() => {}}
        releaseName={isSecond ? 'cache' : 'web'}
        releaseNamespace="default"
        release={isSecond ? secondRelease : release}
        isUpdateRelease
        handleUpdate={() => {}}
      />
    );

    const view = render(dialog(true));
    fireEvent.change(await screen.findByLabelText('Release Description'), {
      target: { value: 'upgrade web' },
    });
    fireEvent.mouseDown(screen.getByLabelText('Versions'));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('1.0.1'));

    view.rerender(dialog(false));
    mockFetchChart.mockResolvedValueOnce({
      charts: [{ name: 'example/redis', version: '2.0.0' }],
    });
    view.rerender(dialog(true, true));

    expect(await screen.findByLabelText('Release Description')).toHaveProperty('value', '');
    expect(mockFetchChart).toHaveBeenLastCalledWith('redis');
    fireEvent.mouseDown(screen.getByLabelText('Versions'));
    const versions = within(screen.getByRole('listbox'));
    expect(versions.queryByText('1.0.1')).toBeNull();
    expect(versions.getByText('2.0.0')).toBeTruthy();
  });

  it('shows the server message when the upgrade request fails', async () => {
    mockUpgradeRelease.mockRejectedValue(
      new Error('Bad Request - chart must come from a registered repository')
    );

    render(
      <EditorDialog
        openEditor
        handleEditor={() => {}}
        releaseName="web"
        releaseNamespace="default"
        release={release}
        isUpdateRelease
        handleUpdate={() => {}}
      />
    );

    fireEvent.change(await screen.findByLabelText('Release Description'), {
      target: { value: 'upgrade web' },
    });
    fireEvent.mouseDown(screen.getByLabelText('Versions'));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('1.0.1'));
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade' }));

    await waitFor(() =>
      expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
        'Error upgrading release web Bad Request - chart must come from a registered repository',
        { variant: 'error', autoHideDuration: 5000 }
      )
    );
  });
});
