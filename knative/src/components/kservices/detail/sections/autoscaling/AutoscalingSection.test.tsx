/*
 * Copyright 2026 The Kubernetes Authors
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

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { KService } from '../../../../../resources/knative';
import { AutoscalingSection } from './AutoscalingSection';

const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  notifySuccess: vi.fn(),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/k8s/configMap', () => ({
  default: { useGet: () => ({ data: null }) },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  SectionBox: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  NameValueTable: ({ rows }: { rows: Array<{ value: ReactNode }> }) => (
    <div>
      {rows.map((row, index) => (
        <div key={index}>{row.value}</div>
      ))}
    </div>
  ),
}));

vi.mock('../../../../common/notifications/useNotify', () => ({
  useNotify: () => ({ notifySuccess: mocks.notifySuccess, notifyError: vi.fn() }),
}));

vi.mock('../../hooks/useKServiceEditMode', () => ({
  useKServiceEditMode: () => ({ isEditMode: true, setIsEditMode: vi.fn() }),
}));

vi.mock('../../permissions/KServicePermissionsProvider', () => ({
  useKServicePermissions: () => ({ canPatchKService: true, isLoading: false }),
}));

vi.mock('../../../../../resources/knative', async () => {
  const helpers = await vi.importActual<
    typeof import('../../../../../resources/knative/autoscalingPatch')
  >('../../../../../resources/knative/autoscalingPatch');

  return {
    KService: { buildAutoscalingPatch: helpers.buildAutoscalingPatch },
    annNumOrClear: helpers.annNumOrClear,
    annStrOrClear: helpers.annStrOrClear,
    specNumOrClear: helpers.specNumOrClear,
  };
});

/**
 * Builds a Knative Service with a target and a max-scale.
 *
 * @param uid - The Service's uid.
 * @param generation - The Service's generation.
 * @param target - The target annotation.
 * @param maxScale - The max-scale annotation.
 * @returns The Knative Service, with a mocked `patch`.
 */
function makeKservice(uid: string, generation: number, target: string, maxScale: string): KService {
  const kservice = {
    cluster: 'cluster-a',
    metadata: {
      name: uid,
      namespace: 'default',
      uid,
      creationTimestamp: '2025-01-01T00:00:00Z',
      generation,
    },
    spec: {
      template: {
        metadata: {
          annotations: {
            'autoscaling.knative.dev/target': target,
            'autoscaling.knative.dev/max-scale': maxScale,
          },
        },
        spec: {
          containers: [
            { image: 'gcr.io/knative-samples/helloworld-go', ports: [{ containerPort: 8080 }] },
          ],
        },
      },
    },
    patch: mocks.patch,
  } satisfies Pick<KService, 'cluster' | 'metadata' | 'spec' | 'patch'>;

  return kservice as unknown as KService;
}

/**
 * Finds the controls the tests use.
 *
 * @returns The target and max-scale inputs, and the Save button of each form.
 */
function getControls() {
  // The settings form has three number inputs. The scale bounds form follows, max-scale second.
  const inputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
  return {
    targetInput: inputs[0],
    maxInput: inputs[4],
    saveSettings: screen.getByRole('button', { name: 'Save autoscaling' }) as HTMLButtonElement,
    saveBounds: screen.getByRole('button', {
      name: 'Save autoscaling (scale bounds)',
    }) as HTMLButtonElement,
  };
}

/** Expects both forms to show service B's own values, with nothing to save. */
function expectServiceB() {
  const { targetInput, maxInput, saveSettings, saveBounds } = getControls();
  expect(targetInput.value).toBe('10');
  expect(maxInput.value).toBe('2');
  expect(saveSettings.disabled).toBe(true);
  expect(saveBounds.disabled).toBe(true);
}

beforeEach(() => {
  mocks.patch.mockReset();
  mocks.notifySuccess.mockReset();
});

describe('AutoscalingSection switching Services', () => {
  const serviceA = makeKservice('service-a', 20, '80', '5');
  const serviceB = makeKservice('service-b', 1, '10', '2');

  it('does not carry unsaved edits to another Service', () => {
    const { rerender } = render(<AutoscalingSection kservice={serviceA} />);
    fireEvent.change(getControls().targetInput, { target: { value: '90' } });
    fireEvent.change(getControls().maxInput, { target: { value: '7' } });

    rerender(<AutoscalingSection kservice={serviceB} />);

    expectServiceB();
  });

  it.each(['saveSettings', 'saveBounds'] as const)(
    'does not show the result of %s on another Service',
    async button => {
      mocks.patch.mockResolvedValue(makeKservice('service-a', 21, '90', '7'));
      const { rerender } = render(<AutoscalingSection kservice={serviceA} />);
      fireEvent.change(getControls().targetInput, { target: { value: '90' } });
      fireEvent.change(getControls().maxInput, { target: { value: '7' } });
      fireEvent.click(getControls()[button]);
      await waitFor(() => expect(mocks.notifySuccess).toHaveBeenCalled());

      rerender(<AutoscalingSection kservice={serviceB} />);

      expectServiceB();
    }
  );

  it('ignores a save that finishes after switching to another Service', async () => {
    let finishSave = () => {};
    mocks.patch.mockReturnValue(
      new Promise(resolve => {
        finishSave = () => resolve(makeKservice('service-a', 21, '80', '7'));
      })
    );
    const { rerender } = render(<AutoscalingSection kservice={serviceA} />);
    fireEvent.change(getControls().maxInput, { target: { value: '7' } });
    fireEvent.click(getControls().saveBounds);

    rerender(<AutoscalingSection kservice={serviceB} />);
    finishSave();
    await waitFor(() => expect(mocks.notifySuccess).toHaveBeenCalled());

    expectServiceB();
  });

  it('keeps unsaved edits when the same Service is updated', () => {
    const { rerender } = render(<AutoscalingSection kservice={serviceA} />);
    fireEvent.change(getControls().maxInput, { target: { value: '7' } });

    rerender(<AutoscalingSection kservice={makeKservice('service-a', 21, '95', '5')} />);

    expect(getControls().targetInput.value).toBe('95');
    expect(getControls().maxInput.value).toBe('7');
  });
});
