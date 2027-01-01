/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RouteComponentProps } from 'react-router-dom';
import { MemoryRouter, Route } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as pipecdApi from '../api/pipecd';
import { ApplicationDetail } from '../components/ApplicationDetail';
import { formatTimestamp } from '../utils/time';
import { appKubernetesSynced, deploymentCompleted } from './fixtures';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      key.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(options?.[name] ?? '')),
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({
  getCluster: () => null,
  getClusterPrefixedPath: (path: string) => path,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  StatusLabel: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

vi.mock('../api/pipecd', async importOriginal => {
  const original = await importOriginal<typeof import('../api/pipecd')>();
  return {
    ...original,
    getApplication: vi.fn(),
    listDeployments: vi.fn(),
    syncApplication: vi.fn(),
    getCommand: vi.fn(),
  };
});

function setupConfigured(): void {
  pipecdApi.saveConfig({ baseURL: 'https://pipecd.example.com', apiKey: 'test-key-xyz' });
}

/** Renders the page and returns a function that moves the route to another id. */
function renderDetail(id = 'app-k8s-001'): (nextId: string) => void {
  let history: RouteComponentProps['history'] | undefined;
  render(
    <MemoryRouter initialEntries={[`/pipecd/applications/${id}`]}>
      <Route path="/pipecd/applications/:id">
        <ApplicationDetail />
      </Route>
      <Route
        render={props => {
          history = props.history;
          return null;
        }}
      />
    </MemoryRouter>
  );
  return nextId => act(() => history!.push(`/pipecd/applications/${nextId}`));
}

describe('ApplicationDetail', () => {
  beforeEach(() => {
    localStorage.clear();
    pipecdApi.saveConfig({ baseURL: '', apiKey: '' });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.mocked(pipecdApi.getApplication).mockReset();
    vi.mocked(pipecdApi.listDeployments).mockReset();
    vi.mocked(pipecdApi.syncApplication).mockReset();
    vi.mocked(pipecdApi.getCommand).mockReset();
  });

  it('shows NotConfigured when there is no saved API key', () => {
    renderDetail();

    expect(screen.getByText(/PipeCD Not Configured/i)).toBeTruthy();
    expect(pipecdApi.getApplication).not.toHaveBeenCalled();
  });

  it('requests the application named in the route', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail('app-k8s-001');

    await screen.findByText('frontend-prod');
    expect(vi.mocked(pipecdApi.getApplication).mock.calls[0][1]).toBe('app-k8s-001');
  });

  it('shows the application metadata', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    expect(await screen.findByText('frontend-prod')).toBeTruthy();
    expect(screen.getByText('github.com/myorg/frontend')).toBeTruthy();
    expect(screen.getByText('k8s/overlays/prod')).toBeTruthy();
    expect(screen.getByText('piped-prod-001')).toBeTruthy();
    expect(screen.getByText('Synced')).toBeTruthy();
  });

  it('lists the deployment history', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({
      deployments: [deploymentCompleted],
      cursor: '',
    });

    renderDetail();

    await screen.findByText('frontend-prod');
    expect(screen.getAllByText('feat: add dark mode support').length).toBeGreaterThan(0);
    expect(screen.getByText('Success')).toBeTruthy();
  });

  it('shows an empty state when the application has no deployments', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    expect(await screen.findByText(/No deployments yet for this application/i)).toBeTruthy();
  });

  it('shows an error when the application cannot be loaded', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockRejectedValue(new Error('application not found'));
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    await screen.findByText(/Failed to load application/i);
    expect(screen.getByText(/application not found/i)).toBeTruthy();
  });

  it('keeps the application usable when only its deployment history fails', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockRejectedValue(new Error('history unavailable'));

    renderDetail();

    expect(await screen.findByText('Failed to load deployments: history unavailable')).toBeTruthy();
    expect(screen.getByText('frontend-prod')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open in PipeCD' })).toBeTruthy();
    expect(screen.queryByText(/Failed to load application/i)).toBeNull();
    expect(screen.queryByText(/No deployments yet/i)).toBeNull();
  });

  it('cancels the history request when the application cannot be loaded', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockRejectedValue(new Error('application not found'));
    vi.mocked(pipecdApi.listDeployments).mockReturnValue(new Promise(() => {}));

    renderDetail();

    await screen.findByText(/Failed to load application/i);
    const options = vi.mocked(pipecdApi.listDeployments).mock.calls[0][1];
    expect(options?.signal?.aborted).toBe(true);
  });

  it('gives up on an application request that hangs', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setupConfigured();
      vi.mocked(pipecdApi.getApplication).mockReturnValue(new Promise(() => {}));
      vi.mocked(pipecdApi.listDeployments).mockReturnValue(new Promise(() => {}));

      renderDetail();

      await vi.advanceTimersByTimeAsync(31000);

      expect(await screen.findByText(/Failed to load application/i)).toBeTruthy();
      expect(screen.getByText('The request timed out.')).toBeTruthy();
      // Without the application, the history request is cancelled too.
      const options = vi.mocked(pipecdApi.listDeployments).mock.calls[0][1];
      expect(options?.signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives up on a deployment history request that hangs', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setupConfigured();
      vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
      vi.mocked(pipecdApi.listDeployments).mockReturnValue(new Promise(() => {}));

      renderDetail();

      expect(await screen.findByText('frontend-prod')).toBeTruthy();
      await vi.advanceTimersByTimeAsync(31000);

      expect(
        await screen.findByText('Failed to load deployments: The request timed out.')
      ).toBeTruthy();
      expect(screen.queryByText('Loading deployments…')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the application while its deployment history is still loading', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockReturnValue(new Promise(() => {}));

    renderDetail();

    expect(await screen.findByText('frontend-prod')).toBeTruthy();
    expect(screen.getByText('Loading deployments…')).toBeTruthy();
    expect(screen.queryByText(/No deployments yet/i)).toBeNull();
  });

  it('shows the last successful deployment as last synced, not the status report', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    await screen.findByText('frontend-prod');
    expect(screen.getByText(formatTimestamp(1721990300))).toBeTruthy();
    expect(screen.queryByText(formatTimestamp(1722000000))).toBeNull();
  });

  it('offers a sync action', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    await screen.findByText('frontend-prod');
    expect(screen.getByRole('button', { name: /^Sync$/ })).toBeTruthy();
  });

  it('does not sync without confirmation', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    await screen.findByText('frontend-prod');
    fireEvent.click(screen.getByRole('button', { name: /^Sync$/ }));

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(pipecdApi.syncApplication).not.toHaveBeenCalled();
  });

  it('keeps the sync result on screen while the page reloads', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setupConfigured();
    // The reload has to stay pending, or the loading state is never rendered.
    let finishReload: (app: typeof appKubernetesSynced) => void = () => {};
    vi.mocked(pipecdApi.getApplication)
      .mockResolvedValueOnce(appKubernetesSynced)
      .mockReturnValueOnce(
        new Promise(resolve => {
          finishReload = resolve;
        })
      );
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });
    vi.mocked(pipecdApi.syncApplication).mockResolvedValue('cmd-1');
    vi.mocked(pipecdApi.getCommand).mockResolvedValue({
      id: 'cmd-1',
      applicationId: 'app-k8s-001',
      deploymentId: 'deploy-1',
      status: 'COMMAND_SUCCEEDED',
      handledAt: 0,
      createdAt: 0,
    });

    renderDetail();
    await screen.findByText('frontend-prod');
    fireEvent.click(screen.getByRole('button', { name: /^Sync$/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sync$/ }));
    await vi.advanceTimersByTimeAsync(2500);

    await waitFor(() => {
      expect(pipecdApi.getApplication).toHaveBeenCalledTimes(2);
    });
    await vi.advanceTimersByTimeAsync(100);
    expect(screen.getByText('Sync started for frontend-prod.')).toBeTruthy();

    finishReload(appKubernetesSynced);
    await vi.advanceTimersByTimeAsync(100);
    expect(screen.getByText('Sync started for frontend-prod.')).toBeTruthy();
  });

  it('shows a warning, not a page error, when the reload after a sync fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setupConfigured();
    vi.mocked(pipecdApi.getApplication)
      .mockResolvedValueOnce(appKubernetesSynced)
      .mockRejectedValueOnce(new Error('network blip'));
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });
    vi.mocked(pipecdApi.syncApplication).mockResolvedValue('cmd-1');
    vi.mocked(pipecdApi.getCommand).mockResolvedValue({
      id: 'cmd-1',
      applicationId: 'app-k8s-001',
      deploymentId: 'deploy-1',
      status: 'COMMAND_SUCCEEDED',
      handledAt: 0,
      createdAt: 0,
    });

    renderDetail();
    await screen.findByText('frontend-prod');
    fireEvent.click(screen.getByRole('button', { name: /^Sync$/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sync$/ }));
    await vi.advanceTimersByTimeAsync(2500);

    expect(await screen.findByText('Could not refresh the application: network blip')).toBeTruthy();
    expect(screen.queryByText(/Failed to load application/i)).toBeNull();
    expect(screen.getByText('frontend-prod')).toBeTruthy();
  });

  it('keeps the deployment list when only the history fails on the reload after a sync', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments)
      .mockResolvedValueOnce({ deployments: [deploymentCompleted], cursor: '' })
      .mockRejectedValueOnce(new Error('history blip'));
    vi.mocked(pipecdApi.syncApplication).mockResolvedValue('cmd-1');
    vi.mocked(pipecdApi.getCommand).mockResolvedValue({
      id: 'cmd-1',
      applicationId: 'app-k8s-001',
      deploymentId: 'deploy-1',
      status: 'COMMAND_SUCCEEDED',
      handledAt: 0,
      createdAt: 0,
    });

    renderDetail();
    await screen.findByText('frontend-prod');
    fireEvent.click(screen.getByRole('button', { name: /^Sync$/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sync$/ }));
    await vi.advanceTimersByTimeAsync(2500);

    // The error names the history, and the list already loaded stays below it.
    expect(await screen.findByText('Failed to load deployments: history blip')).toBeTruthy();
    expect(screen.queryByText(/Could not refresh the application/i)).toBeNull();
    expect(screen.getByRole('table', { name: 'deployment-history' })).toBeTruthy();
  });

  it('does not call the history empty when a sync reload fails before it first loaded', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    // The first history request never answers; the one after the sync fails.
    vi.mocked(pipecdApi.listDeployments)
      .mockReturnValueOnce(new Promise(() => {}))
      .mockRejectedValueOnce(new Error('history blip'));
    vi.mocked(pipecdApi.syncApplication).mockResolvedValue('cmd-1');
    vi.mocked(pipecdApi.getCommand).mockResolvedValue({
      id: 'cmd-1',
      applicationId: 'app-k8s-001',
      deploymentId: 'deploy-1',
      status: 'COMMAND_SUCCEEDED',
      handledAt: 0,
      createdAt: 0,
    });

    renderDetail();
    await screen.findByText('frontend-prod');
    fireEvent.click(screen.getByRole('button', { name: /^Sync$/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sync$/ }));
    await vi.advanceTimersByTimeAsync(2500);

    expect(await screen.findByText('Failed to load deployments: history blip')).toBeTruthy();
    expect(screen.queryByText(/No deployments yet/i)).toBeNull();
  });

  it('does not keep the application when new settings fail to load it', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication)
      .mockResolvedValueOnce(appKubernetesSynced)
      .mockRejectedValue(new Error('unauthenticated'));
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    const navigate = renderDetail('app-k8s-001');
    await screen.findByText('frontend-prod');

    // A new API key, then a re-render of the same page.
    pipecdApi.saveConfig({ baseURL: 'https://pipecd.example.com', apiKey: 'other-key' });
    navigate('app-k8s-001');

    await screen.findByText(/Failed to load application/i);
    expect(screen.queryByText('frontend-prod')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Sync$/ })).toBeNull();
  });

  it('blocks syncing a disabled application', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue({
      ...appKubernetesSynced,
      disabled: true,
    });
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    await screen.findByText('frontend-prod');
    const button = screen.getByRole('button', { name: /^Sync$/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('links back to the applications list', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    const back = await screen.findByRole('link', { name: /Back to applications/i });
    expect(back.getAttribute('href')).toBe('/pipecd/applications');
  });

  it('opens the application in PipeCD with its project', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({ deployments: [], cursor: '' });

    renderDetail();

    const link = await screen.findByRole('link', { name: 'Open in PipeCD' });
    expect(link.getAttribute('href')).toBe(
      'https://pipecd.example.com/applications/app-k8s-001?project=myproject'
    );
  });

  it('does not show the previous application when the next one fails to load', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockImplementation(async (_config, id) => {
      if (id === 'app-k8s-001') return appKubernetesSynced;
      throw new Error('application not found');
    });
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({
      deployments: [deploymentCompleted],
      cursor: '',
    });

    const navigate = renderDetail('app-k8s-001');
    await screen.findByText('frontend-prod');

    navigate('app-missing');

    await screen.findByText(/Failed to load application/i);
    expect(screen.queryByText('frontend-prod')).toBeNull();
    expect(screen.queryByText('feat: add dark mode support')).toBeNull();
    // No Sync button is left behind for the previous application.
    expect(screen.queryByRole('button', { name: /^Sync$/ })).toBeNull();
  });

  it('reloads application and deployments when Refresh is clicked', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication)
      .mockResolvedValueOnce(appKubernetesSynced)
      .mockResolvedValueOnce({ ...appKubernetesSynced, description: 'Updated description' });
    vi.mocked(pipecdApi.listDeployments).mockResolvedValue({
      deployments: [deploymentCompleted],
      cursor: '',
    });

    renderDetail();
    await screen.findByText('frontend-prod');

    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

    expect(await screen.findByText('Updated description')).toBeTruthy();
    expect(pipecdApi.getApplication).toHaveBeenCalledTimes(2);
    expect(pipecdApi.listDeployments).toHaveBeenCalledTimes(2);
  });

  it('loads additional deployments when Load more is clicked', async () => {
    setupConfigured();
    const olderDeployment = {
      ...deploymentCompleted,
      id: 'deploy-older-1',
      summary: 'chore: older release',
    };
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments)
      .mockResolvedValueOnce({ deployments: [deploymentCompleted], cursor: 'page-2' })
      .mockResolvedValueOnce({
        deployments: [deploymentCompleted, olderDeployment],
        cursor: '',
      });

    renderDetail();
    await screen.findByText('frontend-prod');

    const loadMore = await screen.findByRole('button', { name: 'Load more' });
    fireEvent.click(loadMore);

    expect(await screen.findByText('chore: older release')).toBeTruthy();
    // Duplicate from page 2 is not rendered twice.
    expect(screen.getAllByText('feat: add dark mode support')).toHaveLength(1);
    expect(vi.mocked(pipecdApi.listDeployments)).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ applicationId: 'app-k8s-001', cursor: 'page-2' })
    );
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('keeps loaded deployments and shows an error when Load more fails', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments)
      .mockResolvedValueOnce({ deployments: [deploymentCompleted], cursor: 'page-2' })
      .mockRejectedValueOnce(new Error('page 2 failed'));

    renderDetail();
    await screen.findByText('frontend-prod');

    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('Failed to load deployments: page 2 failed')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'deployment-history' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Load more' })).toBeTruthy();
  });

  it('hides Load more if the server repeats the same cursor', async () => {
    setupConfigured();
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments)
      .mockResolvedValueOnce({ deployments: [deploymentCompleted], cursor: 'same-cursor' })
      .mockResolvedValueOnce({ deployments: [], cursor: 'same-cursor' });

    renderDetail();
    await screen.findByText('frontend-prod');

    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    });
  });

  it('disables Load more while Refresh is in flight', async () => {
    setupConfigured();
    let finishRefresh: (res: {
      deployments: (typeof deploymentCompleted)[];
      cursor: string;
    }) => void = () => {};
    vi.mocked(pipecdApi.getApplication).mockResolvedValue(appKubernetesSynced);
    vi.mocked(pipecdApi.listDeployments)
      .mockResolvedValueOnce({ deployments: [deploymentCompleted], cursor: 'old-cursor' })
      .mockReturnValueOnce(
        new Promise(resolve => {
          finishRefresh = resolve;
        })
      );

    renderDetail();
    await screen.findByText('frontend-prod');
    const loadMore = (await screen.findByRole('button', {
      name: 'Load more',
    })) as HTMLButtonElement;
    expect(loadMore.disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

    await waitFor(() => {
      expect(loadMore.disabled).toBe(true);
    });
    fireEvent.click(loadMore);
    expect(pipecdApi.listDeployments).toHaveBeenCalledTimes(2);

    finishRefresh({ deployments: [deploymentCompleted], cursor: 'new-cursor' });
    await waitFor(() => {
      expect(loadMore.disabled).toBe(false);
    });
  });
});
