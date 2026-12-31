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

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { EditorDialog } from './EditorDialog';

const { enqueueSnackbar, request } = vi.hoisted(() => ({
  enqueueSnackbar: vi.fn(),
  request: vi.fn(),
}));

const translate = (key: string, values?: Record<string, unknown>) =>
  values
    ? Object.entries(values).reduce(
        (message, [name, value]) => message.replace(`{{ ${name} }}`, String(value)),
        key
      )
    : key;
const useTranslation = vi.fn(() => ({ t: translate }));
const getHeadlampVersion = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { request },
  Headlamp: { prototype: { getVersion: () => ({ VERSION: getHeadlampVersion() }) } },
  getHeadlampAPIHeaders: () => ({}),
  useTranslation: () => useTranslation(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div>{children}</div> : null,
  Loader: ({ title }: { title: string }) => <div>{title}</div>,
}));

vi.mock('@monaco-editor/react', () => ({ default: () => null }));
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }));

const json = (data: unknown) => Response.json(data);

const installed = { name: 'bitnami/keycloak', version: '1.0.0', repository: 'bitnami' };

function dialog(openEditor: boolean, isUpdateRelease = true) {
  return (
    <EditorDialog
      openEditor={openEditor}
      isUpdateRelease={isUpdateRelease}
      release={{ chart: { metadata: { name: 'keycloak' }, values: {} }, config: {} }}
      releaseName="keycloak"
      releaseNamespace="default"
      handleEditor={() => {}}
      handleUpdate={() => {}}
    />
  );
}

async function openVersions() {
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Versions' }));
  return within(screen.getByRole('listbox'));
}

beforeEach(() => {
  enqueueSnackbar.mockClear();
  request.mockReset();
  getHeadlampVersion.mockReset().mockReturnValue('v0.47.0');
  useTranslation.mockReset().mockReturnValue({ t: translate });
});

it('offers newly published versions on each open and excludes similarly named charts', async () => {
  let publishedVersion = '2.0.0';
  let charts = [
    installed,
    { name: 'other/keycloak-helper', version: '9.0.0', repository: 'other' },
  ];
  request.mockImplementation(async (path: string, { method, body }) => {
    if (path === '/helm/charts?filter=keycloak') return json({ charts });
    if (path === '/helm/repositories' && method === 'GET') {
      return json({
        repositories: [
          { name: 'bitnami', url: 'https://charts.example.test/bitnami' },
          { name: 'other', url: 'https://charts.example.test/other' },
        ],
      });
    }
    if (path === '/helm/repositories' && method === 'POST') {
      expect(JSON.parse(body)).toEqual({
        name: 'bitnami',
        url: 'https://charts.example.test/bitnami',
      });
      charts = [...charts, { ...installed, version: publishedVersion }];
      return json({});
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  });

  const { rerender } = render(dialog(true));
  const first = await openVersions();
  expect(first.getAllByRole('option').map(option => option.textContent)).toEqual([
    '2.0.0',
    '1.0.0',
  ]);
  fireEvent.click(first.getByRole('option', { name: '2.0.0' }));

  rerender(dialog(false));
  publishedVersion = '3.0.0';
  rerender(dialog(true));
  const reopened = await openVersions();
  expect(reopened.getAllByRole('option').map(option => option.textContent)).toEqual([
    '3.0.0',
    '2.0.0',
    '1.0.0',
  ]);
});

it.each(['v0.44.0', 'v0.45.0-rc.1', ''])(
  'keeps cached versions without rewriting repositories on Headlamp %j',
  async version => {
    getHeadlampVersion.mockReturnValue(version);
    request.mockImplementation(async (path: string) => {
      if (path === '/helm/charts?filter=keycloak') return json({ charts: [installed] });
      if (path === '/helm/repositories')
        return {
          repositories: [{ name: 'bitnami', url: 'https://charts.example.test/bitnami' }],
        };
      throw new Error(`Unexpected request: ${path}`);
    });

    render(dialog(true));

    expect((await openVersions()).getByRole('option', { name: '1.0.0' })).toBeTruthy();
    expect(request.mock.calls.map(([path, { method }]) => [path, method])).toEqual([
      ['/helm/charts?filter=keycloak', 'GET'],
    ]);
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Some chart versions could not be refreshed. Cached versions are still available.',
      expect.objectContaining({ variant: 'warning' })
    );
  }
);

it('does not restart the lookup when the translator changes during loading', async () => {
  useTranslation.mockReturnValueOnce({ t: key => key });
  request.mockImplementation(async (path: string) => {
    if (path === '/helm/charts?filter=keycloak') return json({ charts: [installed] });
    if (path === '/helm/repositories') return json({ repositories: [] });
    throw new Error(`Unexpected request: ${path}`);
  });

  render(dialog(true));

  expect((await openVersions()).getByRole('option', { name: '1.0.0' })).toBeTruthy();
  expect(
    request.mock.calls.filter(([path]) => path === '/helm/charts?filter=keycloak')
  ).toHaveLength(1);
});

it('shows Values after closing Upgrade while its chart lookup is pending', async () => {
  let rejectLookup: (error: Error) => void;
  request.mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectLookup = reject;
    })
  );

  const { rerender } = render(dialog(true));
  expect(screen.getByText('Loading Chart Versions')).toBeTruthy();

  rerender(dialog(false));
  rerender(dialog(true, false));
  expect(screen.getByRole('checkbox', { name: /default and user defined values/i })).toBeTruthy();
  expect(screen.queryByText('Loading Chart Versions')).toBeNull();

  await act(async () => rejectLookup(new Error('Chart lookup failed')));
  expect(enqueueSnackbar).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});

it('offers cached versions with a warning when every repository refresh fails', async () => {
  request.mockImplementation(async (path: string, { method }) => {
    if (path === '/helm/charts?filter=keycloak') return json({ charts: [installed] });
    if (path === '/helm/repositories' && method === 'GET') {
      return json({
        repositories: [{ name: 'bitnami', url: 'https://charts.example.test/bitnami' }],
      });
    }
    throw new Error('Repository unavailable');
  });

  render(dialog(true));

  expect((await openVersions()).getByRole('option', { name: '1.0.0' })).toBeTruthy();
  expect(screen.queryByText('Loading Chart Versions')).toBeNull();
  expect(enqueueSnackbar).toHaveBeenCalledWith(
    'Some chart versions could not be refreshed. Cached versions are still available.',
    expect.objectContaining({ variant: 'warning' })
  );
});

it('offers both fresh and cached versions when only one repository refresh succeeds', async () => {
  const mirror = { ...installed, name: 'mirror/keycloak', repository: 'mirror' };
  let charts = [installed, mirror];
  request.mockImplementation(async (path: string, { method, body }) => {
    if (path === '/helm/charts?filter=keycloak') return json({ charts });
    if (path === '/helm/repositories' && method === 'GET') {
      return json({
        repositories: [
          { name: 'bitnami', url: 'https://charts.example.test/bitnami' },
          { name: 'mirror', url: 'https://charts.example.test/mirror' },
        ],
      });
    }
    if (path === '/helm/repositories' && method === 'POST') {
      if (JSON.parse(body).name === 'mirror') throw new Error('Repository unavailable');
      charts = [{ ...installed, version: '2.0.0' }];
      return json({});
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  });

  render(dialog(true));

  const versions = await openVersions();
  expect(versions.getAllByRole('option').map(option => option.textContent)).toEqual([
    '2.0.0',
    '1.0.0',
  ]);
  expect(enqueueSnackbar).toHaveBeenCalledWith(
    'Some chart versions could not be refreshed. Cached versions are still available.',
    expect.objectContaining({ variant: 'warning' })
  );
});

it('shows the server message when the upgrade request fails', async () => {
  request.mockImplementation(async (path: string, { method }) => {
    if (path === '/helm/charts?filter=keycloak') return json({ charts: [installed] });
    if (path === '/helm/repositories') return json({ repositories: [] });
    if (method === 'PUT' && path === '/helm/releases/upgrade?name=keycloak&namespace=default') {
      throw new Error('Bad Request - chart must come from a registered repository');
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  });

  render(dialog(true));
  fireEvent.change(await screen.findByLabelText('Release Description'), {
    target: { value: 'upgrade keycloak' },
  });
  fireEvent.click((await openVersions()).getByRole('option', { name: '1.0.0' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upgrade' }));

  await waitFor(() =>
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Error upgrading release keycloak Bad Request - chart must come from a registered repository',
      { variant: 'error', autoHideDuration: 5000 }
    )
  );
});
