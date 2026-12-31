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

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PluginDetail } from './Detail';

const { mockCancel, mockFetch, mockGetStatus, mockInstall, mockList, mockUninstall } = vi.hoisted(
  () => ({
    mockCancel: vi.fn(),
    mockFetch: vi.fn(),
    mockGetStatus: vi.fn(),
    mockInstall: vi.fn(),
    mockList: vi.fn(),
    mockUninstall: vi.fn(),
  })
);

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  PluginManager: {
    cancel: mockCancel,
    getStatus: mockGetStatus,
    install: mockInstall,
    list: mockList,
    uninstall: mockUninstall,
  },
  Router: {
    createRouteURL: (routeName: string) => `/${routeName}`,
  },
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values
        ? Object.entries(values).reduce(
            (message, [name, value]) => message.replace(`{{${name}}}`, value),
            key
          )
        : key,
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  ActionButton: ({ description, onClick }: { description: string; onClick: () => void }) => (
    <button onClick={onClick}>{description}</button>
  ),
  Link: ({ children }: { children: ReactNode }) => <>{children}</>,
  Loader: () => <div>Loading</div>,
  NameValueTable: () => null,
  SectionBox: ({ title }: { title: ReactNode }) => <div>{title}</div>,
  SectionHeader: ({ title, actions }: { title: string; actions: ReactNode[] }) => (
    <div>
      <h1>{title}</h1>
      {actions.map((action, index) => (
        <span key={index}>{action}</span>
      ))}
    </div>
  ),
}));

vi.mock('@mui/material', async () => {
  const actual = await vi.importActual<typeof import('@mui/material')>('@mui/material');
  return {
    ...actual,
    Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  };
});

vi.mock('./LoadingButton', () => ({
  default: ({ onCancel }: { onCancel: () => void }) => <button onClick={onCancel}>Cancel</button>,
}));

vi.mock('react-router', () => ({
  useParams: () => ({
    repoName: 'test-repo',
    pluginName: 'test-plugin',
  }),
}));

const pluginDetail = {
  isInstalled: false,
  currentVersion: '',
  packageName: '',
  updateAvailable: false,
  package_id: '1',
  name: 'test-plugin',
  normalized_name: 'test-plugin',
  is_operator: false,
  display_name: 'Test Plugin',
  description: 'A test plugin',
  logo_image_id: '',
  readme: '# Test Plugin',
  data: {
    'headlamp/plugin/archive-url': 'https://example.com/archive',
    'headlamp/plugin/distro-compat': 'Any',
    'headlamp/plugin/version-compat': '1.0.0',
    'headlamp/plugin/archive-checksum': 'abc123',
  },
  version: '1.0.0',
  available_versions: [
    { version: '1.0.0', contains_security_updates: false, prerelease: false, ts: 1 },
  ],
  deprecated: false,
  contains_security_updates: false,
  prerelease: false,
  signed: true,
  has_values_schema: false,
  has_changelog: false,
  ts: 1,
  repository: {
    repository_id: 'repo1',
    name: 'test-repo',
    display_name: 'Test Repo',
    url: 'https://example.com',
    branch: 'main',
    private: false,
    kind: 0,
    verified_publisher: true,
    official: true,
    scanner_disabled: false,
    user_alias: 'test-user',
  },
  stats: {
    subscriptions: 0,
    webhooks: 0,
  },
  production_organizations_count: 0,
  relative_path: '/plugins/test-plugin',
};

describe('PluginDetail', () => {
  beforeEach(() => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ ...pluginDetail }),
    });
    mockGetStatus.mockResolvedValue({ type: 'success', message: 'Installed' });
    mockCancel.mockResolvedValue(undefined);
    mockInstall.mockResolvedValue(undefined);
    mockUninstall.mockResolvedValue(undefined);
    mockList.mockResolvedValue([]);
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('starts only one status poll when an install action begins', async () => {
    render(<PluginDetail />);

    fireEvent.click(await screen.findByRole('button', { name: 'Install' }));

    await waitFor(() => {
      expect(mockInstall).toHaveBeenCalledWith(
        'test-repo_test-plugin',
        'Test Plugin',
        'https://artifacthub.io/packages/headlamp/test-repo/test-plugin/1.0.0'
      );
      // Initial page load, action start, then completion reload should not duplicate status polling.
      expect(mockFetch).toHaveBeenCalledTimes(3);
      expect(mockGetStatus).toHaveBeenCalledTimes(1);
    });
  });

  const installedPlugin = {
    folderName: 'test-plugin',
    pluginName: 'test-plugin-pkg',
    artifacthubVersion: '1.0.0',
  };

  it('resets the uninstall action and shows an error when status polling rejects', async () => {
    mockList.mockResolvedValue([installedPlugin]);
    mockGetStatus.mockRejectedValue(new Error('Timeout exceeded without a matching response'));

    render(<PluginDetail />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uninstall' }));

    await waitFor(() => {
      expect(mockUninstall).toHaveBeenCalledWith('test-repo_test-plugin', 'test-plugin-pkg');
    });

    // The spinner (mocked as a Cancel button) must go away and the Uninstall button must return.
    expect(await screen.findByRole('button', { name: 'Uninstall' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(await screen.findByText(/An unexpected error occurred/)).toBeTruthy();
  });

  it('resets the uninstall action when status polling stops on a falsy response', async () => {
    mockList.mockResolvedValue([installedPlugin]);
    mockGetStatus
      .mockResolvedValueOnce({ type: 'progress', message: 'Uninstalling' })
      .mockResolvedValue(undefined);

    render(<PluginDetail />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uninstall' }));

    await waitFor(
      () => {
        expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Uninstall' })).toBeTruthy();
      },
      { timeout: 3000 }
    );
  });

  it('resets the uninstall action cleanly when the first status response is falsy', async () => {
    mockList.mockResolvedValue([installedPlugin]);
    mockGetStatus.mockResolvedValueOnce(undefined);

    render(<PluginDetail />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uninstall' }));

    await waitFor(() => {
      expect(mockGetStatus).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Uninstall' })).toBeTruthy();
    });
    expect(screen.queryByText(/An unexpected error occurred/)).toBeNull();
  });

  it('stops polling when cancelled so a stale poll cannot clobber a restarted action', async () => {
    mockList.mockResolvedValue([installedPlugin]);
    let resolveFirstPoll!: (value: unknown) => void;
    mockGetStatus
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirstPoll = resolve;
          })
      )
      .mockImplementationOnce(() => new Promise(() => {}));

    render(<PluginDetail />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uninstall' }));
    const cancelButton = await screen.findByRole('button', { name: 'Cancel' });
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    // Cancel the first action and immediately start a second one while the first poll is still in flight.
    fireEvent.click(cancelButton);
    expect(mockCancel).toHaveBeenCalledWith('test-repo_test-plugin');

    fireEvent.click(await screen.findByRole('button', { name: 'Uninstall' }));
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeTruthy();
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(2));

    // Resolving the stale first poll with undefined must not clear the newly started second action.
    resolveFirstPoll(undefined);
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Uninstall' })).toBeNull();
  });

  it('stops background polling when the component unmounts', async () => {
    mockList.mockResolvedValue([installedPlugin]);
    mockGetStatus.mockResolvedValue({ type: 'progress', message: 'Uninstalling' });

    const { unmount } = render(<PluginDetail />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uninstall' }));
    await waitFor(() => expect(mockGetStatus).toHaveBeenCalledTimes(1));

    unmount();
    await new Promise(resolve => setTimeout(resolve, 1200));

    expect(mockGetStatus).toHaveBeenCalledTimes(1);
  });

  it('stops loading and shows an error alert when fetching plugin details fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockFetch.mockRejectedValue(new Error('offline'));

    render(<PluginDetail />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(
      'https://artifacthub.io/packages/headlamp/test-repo/test-plugin'
    );
    expect(alert.textContent).toContain('offline');
    expect(screen.queryByText('Loading')).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('keeps loaded details visible and shows an error alert when a refresh fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockGetStatus.mockImplementation(() => new Promise(() => {}));
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ...pluginDetail }),
      })
      .mockRejectedValueOnce(new Error('gateway timeout'));

    render(<PluginDetail />);

    fireEvent.click(await screen.findByRole('button', { name: 'Install' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('gateway timeout');
    expect(screen.getAllByRole('heading', { name: 'Test Plugin' })).toHaveLength(2);
    expect(screen.queryByText('Loading')).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('ignores fetch errors after the component unmounts', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let rejectFetch!: (reason?: unknown) => void;
    mockFetch.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectFetch = reject;
        })
    );

    const { unmount } = render(<PluginDetail />);
    unmount();

    rejectFetch(new Error('aborted'));
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('ignores resolved fetches after the component unmounts', async () => {
    let resolveFetch!: (value: unknown) => void;
    mockFetch.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveFetch = resolve;
        })
    );

    const { unmount } = render(<PluginDetail />);
    unmount();

    resolveFetch({
      ok: true,
      json: async () => ({ ...pluginDetail }),
    });
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(mockList).not.toHaveBeenCalled();
  });
});
