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
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SyncAction, SyncWithoutSourceAction } from './index';

const mockEnqueueSnackbar = vi.fn();

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, string>) =>
      vars ? Object.entries(vars).reduce((s, [k, v]) => s.replace(`{{${k}}}`, v), key) : key,
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  ActionButton: ({ description, onClick }: { description: string; onClick: () => void }) => (
    <button type="button" onClick={onClick}>
      {description}
    </button>
  ),
  ConfirmDialog: () => null,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/lib/k8s/cluster', () => ({
  KubeObject: class {},
}));

vi.mock('notistack', () => ({
  useSnackbar: () => ({ enqueueSnackbar: mockEnqueueSnackbar }),
}));

vi.mock('../sources/Source', () => ({
  useSource: () => null,
}));

function makeResource() {
  const patch = vi.fn().mockResolvedValue({});
  const get = vi.fn().mockResolvedValue(undefined);
  return {
    patch,
    get,
    resource: {
      metadata: { name: 'podinfo', namespace: 'flux-system' },
      jsonData: { metadata: { name: 'podinfo', namespace: 'flux-system' }, spec: {} },
      constructor: {
        apiEndpoint: { patch, get },
      },
    },
  };
}

describe('flux sync actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('SyncAction handles missing status without throwing and notifies on matching reconcile timestamp', async () => {
    const { resource, patch, get } = makeResource();

    get.mockImplementation(async (_ns, _name, cb: (res: unknown) => void) => {
      const requestedDate =
        patch.mock.calls[0][0].metadata.annotations['reconcile.fluxcd.io/requestedAt'];
      expect(() => cb({ status: undefined })).not.toThrow();
      cb({ status: { lastHandledReconcileAt: requestedDate } });
    });

    render(<SyncAction resource={resource} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync' }));

    await waitFor(() => {
      expect(mockEnqueueSnackbar).toHaveBeenCalledWith('Successfully synced podinfo', {
        variant: 'success',
      });
    });
  });

  it('SyncWithoutSourceAction sends sync request only once and handles missing status', async () => {
    const { resource, patch, get } = makeResource();

    get.mockImplementation(async (_ns, _name, cb: (res: unknown) => void) => {
      const requestedDate =
        patch.mock.calls[0][0].metadata.annotations['reconcile.fluxcd.io/requestedAt'];
      expect(() => cb({ status: undefined })).not.toThrow();
      cb({ status: { lastHandledReconcileAt: requestedDate } });
    });

    render(<SyncWithoutSourceAction resource={resource} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync without source' }));

    await waitFor(() => {
      expect(mockEnqueueSnackbar).toHaveBeenCalledWith('Successfully synced podinfo', {
        variant: 'success',
      });
    });

    expect(patch).toHaveBeenCalledTimes(1);
  });
});
