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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VANILLA_HELM_REPO } from '../../constants/catalog';
import { EditorDialog } from './EditorDialog';

const {
  mockFetchChartValues,
  mockFetchChartDetail,
  mockAddRepository,
  mockCreateRelease,
  mockGetActionStatus,
  mockEnqueueSnackbar,
} = vi.hoisted(() => ({
  mockFetchChartValues: vi.fn(),
  mockFetchChartDetail: vi.fn(),
  mockAddRepository: vi.fn(),
  mockCreateRelease: vi.fn(),
  mockGetActionStatus: vi.fn(),
  mockEnqueueSnackbar: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      Namespace: { useList: () => [[{ metadata: { name: 'default' } }], null] },
    },
  },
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

vi.mock('../../api/charts', () => ({
  fetchChartDetailFromArtifact: mockFetchChartDetail,
  fetchChartValues: mockFetchChartValues,
}));

vi.mock('../../api/releases', () => ({
  createRelease: mockCreateRelease,
  getActionStatus: mockGetActionStatus,
}));
vi.mock('../../api/repository', () => ({ addRepository: mockAddRepository }));
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockEnqueueSnackbar }) }));

const podinfo = {
  name: 'podinfo',
  version: '6.0.0',
  package_id: 'podinfo-id',
  repository: { name: 'podinfo' },
};
const nginx = {
  name: 'nginx',
  version: '1.0.0',
  package_id: 'nginx-id',
  repository: { name: 'bitnami' },
};

function renderDialog(chart: typeof podinfo) {
  return (
    <EditorDialog
      openEditor
      chart={chart}
      handleEditor={() => {}}
      chartProfile={VANILLA_HELM_REPO}
    />
  );
}

const installDisabled = () =>
  (screen.getByRole('button', { name: 'Install' }) as HTMLButtonElement).disabled;

describe('EditorDialog', () => {
  beforeEach(() => {
    mockFetchChartDetail.mockReset();
    mockFetchChartValues.mockReset();
    mockFetchChartDetail.mockImplementation((name: string) =>
      Promise.resolve({
        available_versions:
          name === 'podinfo'
            ? [{ version: '6.0.0' }, { version: '5.0.0' }]
            : [{ version: '1.0.0' }],
      })
    );
    // The first values fetch fails, later ones work.
    mockFetchChartValues
      .mockRejectedValueOnce(new Error('Request failed'))
      .mockResolvedValue('replicaCount: 1\n');
  });

  it('enables Install again when another version loads after a failed values fetch', async () => {
    render(renderDialog(podinfo));

    await waitFor(() => expect(mockFetchChartValues).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(installDisabled()).toBe(true));

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Versions *' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('5.0.0'));

    await waitFor(() =>
      expect(mockFetchChartValues).toHaveBeenLastCalledWith('podinfo-id', '5.0.0')
    );
    await waitFor(() => expect(installDisabled()).toBe(false));
  });

  it('enables Install for the next chart after a failed values fetch', async () => {
    const { rerender } = render(renderDialog(podinfo));
    await waitFor(() => expect(installDisabled()).toBe(true));

    rerender(renderDialog(nginx));

    await waitFor(() => expect(mockFetchChartValues).toHaveBeenLastCalledWith('nginx-id', '1.0.0'));
    await waitFor(() => expect(installDisabled()).toBe(false));
  });

  describe('install errors', () => {
    const repositoryError = Object.assign(
      new Error(
        'Bad Gateway - failed to download or parse the repository index (reference: 0123456789abcdef)'
      ),
      { status: 502 }
    );

    beforeEach(() => {
      mockFetchChartValues.mockReset().mockResolvedValue('replicaCount: 1\n');
      mockAddRepository.mockReset();
      mockCreateRelease.mockReset();
      mockGetActionStatus.mockReset();
      mockEnqueueSnackbar.mockReset();
    });

    async function submitInstall() {
      render(renderDialog(nginx));
      await waitFor(() => expect(installDisabled()).toBe(false));

      fireEvent.change(screen.getByLabelText('Release Name *'), { target: { value: 'web' } });
      fireEvent.change(screen.getByLabelText('Release Description *'), {
        target: { value: 'install web' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    }

    it('shows the server message and reference when adding the repository fails', async () => {
      mockAddRepository.mockRejectedValue(repositoryError);

      await submitInstall();

      await waitFor(() =>
        expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
          `Error adding repository ${repositoryError.message}`,
          { variant: 'error' }
        )
      );
      expect(mockCreateRelease).not.toHaveBeenCalled();
    });

    describe('status checks', () => {
      beforeEach(() => {
        // The dialog checks the status every 2 seconds. Fake timers skip the
        // waits; shouldAdvanceTime keeps Testing Library's waitFor working.
        vi.useFakeTimers({ shouldAdvanceTime: true });
        mockAddRepository.mockResolvedValue({ message: 'success' });
        mockCreateRelease.mockResolvedValue({ message: 'install request accepted' });
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      async function runStatusChecks(count: number) {
        await submitInstall();
        await waitFor(() => expect(mockCreateRelease).toHaveBeenCalled());

        for (let check = 1; check <= count; check++) {
          await vi.advanceTimersByTimeAsync(2000);
          await waitFor(() => expect(mockGetActionStatus).toHaveBeenCalledTimes(check));
        }
      }

      it('reports the error after three failed status checks in a row', async () => {
        mockGetActionStatus.mockRejectedValue(new Error('Internal Server Error - lookup failed'));

        await runStatusChecks(3);

        await waitFor(() =>
          expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
            'Error checking the status of release web: Internal Server Error - lookup failed',
            { variant: 'error' }
          )
        );
        await vi.advanceTimersByTimeAsync(10000);
        expect(mockGetActionStatus).toHaveBeenCalledTimes(3);
      });

      it('keeps checking after a failed status check', async () => {
        mockGetActionStatus
          .mockRejectedValueOnce(new Error('Service Unavailable'))
          .mockResolvedValue({ status: 'success' });

        await runStatusChecks(2);

        await waitFor(() =>
          expect(mockEnqueueSnackbar).toHaveBeenCalledWith('Release web created successfully', {
            variant: 'success',
          })
        );
        expect(mockEnqueueSnackbar).not.toHaveBeenCalledWith(
          expect.stringContaining('Error checking the status'),
          expect.anything()
        );
      });
    });
  });
});
