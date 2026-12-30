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

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { KService } from '../../../../../resources/knative';
import ScaleBoundsSection from './ScaleBoundsSection';

const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  isEditMode: true,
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
  useNotify: () => ({ notifySuccess: mocks.notifySuccess, notifyError: mocks.notifyError }),
}));

vi.mock('../../hooks/useKServiceEditMode', () => ({
  useKServiceEditMode: () => ({ isEditMode: mocks.isEditMode, setIsEditMode: vi.fn() }),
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
  };
});

/**
 * Builds a Knative Service whose revision template has the given annotations.
 *
 * @param annotations - The template annotations.
 * @param generation - The Service's generation, which the cluster raises on every spec change.
 * @returns The Knative Service, with a mocked `patch`.
 */
function makeKservice(annotations: Record<string, string>, generation = 1): KService {
  const kservice = {
    metadata: {
      name: 'hello',
      namespace: 'default',
      uid: 'hello-uid',
      creationTimestamp: '2025-01-01T00:00:00Z',
      generation,
    },
    spec: {
      template: {
        metadata: { annotations },
        spec: {
          containers: [
            { image: 'gcr.io/knative-samples/helloworld-go', ports: [{ containerPort: 8080 }] },
          ],
        },
      },
    },
    patch: mocks.patch,
  } satisfies Pick<KService, 'metadata' | 'spec' | 'patch'>;

  return kservice as unknown as KService;
}

/**
 * Renders the section for a Knative Service with the given template annotations.
 *
 * @param annotations - The template annotations.
 * @returns The Save button.
 */
function renderSection(annotations: Record<string, string>) {
  render(
    <ScaleBoundsSection cluster="cluster-a" kservice={makeKservice(annotations)} defaults={null} />
  );
  return screen.getByRole('button', {
    name: 'Save autoscaling (scale bounds)',
  }) as HTMLButtonElement;
}

/**
 * Reads the annotations from the one patch the section sent.
 *
 * @returns The annotations in the patch.
 */
function savedAnnotations(): Record<string, string | null> {
  expect(mocks.patch).toHaveBeenCalledTimes(1);
  return mocks.patch.mock.calls[0][0].spec.template.metadata.annotations;
}

beforeEach(() => {
  mocks.isEditMode = true;
  mocks.patch.mockReset();
  mocks.patch.mockResolvedValue(undefined);
  mocks.notifySuccess.mockReset();
  mocks.notifyError.mockReset();
});

describe('ScaleBoundsSection clearing', () => {
  it('sends null for the bounds that are cleared and keeps the others', async () => {
    const saveButton = renderSection({
      'autoscaling.knative.dev/min-scale': '1',
      'autoscaling.knative.dev/max-scale': '5',
      'autoscaling.knative.dev/window': '60s',
    });

    fireEvent.change(screen.getByDisplayValue('1'), { target: { value: '' } });
    fireEvent.change(screen.getByDisplayValue('60s'), { target: { value: '' } });

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    const annotations = savedAnnotations();
    expect(annotations['autoscaling.knative.dev/min-scale']).toBeNull();
    expect(annotations['autoscaling.knative.dev/window']).toBeNull();
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/max-scale');
  });

  it('omits the bounds that were never set', async () => {
    const saveButton = renderSection({ 'autoscaling.knative.dev/max-scale': '5' });

    fireEvent.change(screen.getByDisplayValue('5'), { target: { value: '6' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    const annotations = savedAnnotations();
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/min-scale');
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/initial-scale');
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/activation-scale');
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/scale-down-delay');
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/window');
  });
});

describe('ScaleBoundsSection external updates', () => {
  /**
   * Builds the section for the given annotations. Rendering it again with other annotations acts
   * like a cluster update that arrives while the page is open.
   *
   * @param annotations - The template annotations now in the cluster.
   * @param generation - The Service's generation.
   * @returns The section element.
   */
  function sectionWith(annotations: Record<string, string>, generation?: number) {
    return (
      <ScaleBoundsSection
        cluster="cluster-a"
        kservice={makeKservice(annotations, generation)}
        defaults={null}
      />
    );
  }

  /**
   * Finds the controls the tests use.
   *
   * @returns The min-scale and max-scale inputs and the Save button.
   */
  function getControls() {
    const [minInput, maxInput] = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    const saveButton = screen.getByRole('button', {
      name: 'Save autoscaling (scale bounds)',
    }) as HTMLButtonElement;
    return { minInput, maxInput, saveButton };
  }

  it('shows an annotation that was changed outside the page', () => {
    mocks.isEditMode = false;
    const { rerender } = render(sectionWith({ 'autoscaling.knative.dev/min-scale': '1' }));
    expect(screen.getByText('1')).toBeTruthy();

    rerender(sectionWith({ 'autoscaling.knative.dev/min-scale': '3' }));

    expect(screen.queryByText('1')).toBeNull();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('leaves an externally added min-scale out of the patch when only max-scale is edited', async () => {
    const { rerender } = render(sectionWith({}));
    rerender(sectionWith({ 'autoscaling.knative.dev/min-scale': '3' }));

    const { maxInput, saveButton } = getControls();
    fireEvent.change(maxInput, { target: { value: '7' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    expect(savedAnnotations()).toEqual({ 'autoscaling.knative.dev/max-scale': '7' });
  });

  it('keeps an unsaved edit while an untouched field follows the cluster', () => {
    const { rerender } = render(sectionWith({ 'autoscaling.knative.dev/min-scale': '1' }));
    fireEvent.change(getControls().maxInput, { target: { value: '7' } });

    rerender(sectionWith({ 'autoscaling.knative.dev/min-scale': '3' }));

    const { minInput, maxInput } = getControls();
    expect(maxInput.value).toBe('7');
    expect(minInput.value).toBe('3');
  });

  it('sends null for a cleared field without reverting an external update', async () => {
    const { rerender } = render(
      sectionWith({
        'autoscaling.knative.dev/min-scale': '1',
        'autoscaling.knative.dev/max-scale': '5',
      })
    );
    rerender(
      sectionWith({
        'autoscaling.knative.dev/min-scale': '1',
        'autoscaling.knative.dev/max-scale': '9',
      })
    );

    const { minInput, saveButton } = getControls();
    fireEvent.change(minInput, { target: { value: '' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    expect(savedAnnotations()).toEqual({ 'autoscaling.knative.dev/min-scale': null });
  });

  it('keeps the edit when saving fails', async () => {
    mocks.patch.mockRejectedValue(new Error('denied'));
    render(sectionWith({ 'autoscaling.knative.dev/min-scale': '1' }));

    const { maxInput, saveButton } = getControls();
    fireEvent.change(maxInput, { target: { value: '7' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.notifyError).toHaveBeenCalled());
    await waitFor(() => expect(saveButton.disabled).toBe(false));

    expect(maxInput.value).toBe('7');
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps showing the saved value until the cluster update arrives', async () => {
    const before = { 'autoscaling.knative.dev/max-scale': '5' };
    mocks.patch.mockResolvedValue(makeKservice({ 'autoscaling.knative.dev/max-scale': '7' }, 2));
    const { rerender } = render(sectionWith(before, 1));

    const { maxInput, saveButton } = getControls();
    fireEvent.change(maxInput, { target: { value: '7' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.notifySuccess).toHaveBeenCalled());

    // An older copy of the Service must not bring the old value back.
    rerender(sectionWith(before, 1));
    expect(getControls().maxInput.value).toBe('7');
    expect(getControls().saveButton.disabled).toBe(true);

    // The edit is gone, so a later external update is shown.
    rerender(sectionWith({ 'autoscaling.knative.dev/max-scale': '9' }, 3));
    expect(getControls().maxInput.value).toBe('9');
  });

  it('enables Save only while a field differs from the cluster', () => {
    const { rerender } = render(sectionWith({ 'autoscaling.knative.dev/max-scale': '5' }));
    const { maxInput, saveButton } = getControls();
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(maxInput, { target: { value: '7' } });
    expect(saveButton.disabled).toBe(false);

    fireEvent.change(maxInput, { target: { value: '5' } });
    expect(saveButton.disabled).toBe(true);

    // Typing the old value back undid the edit, so the field follows the cluster again.
    rerender(sectionWith({ 'autoscaling.knative.dev/max-scale': '9' }));
    expect(maxInput.value).toBe('9');
    expect(saveButton.disabled).toBe(true);
  });

  it('drops unsaved edits on Reset and when Edit Mode is turned off', () => {
    const annotations = { 'autoscaling.knative.dev/max-scale': '5' };
    const { rerender } = render(sectionWith(annotations));

    fireEvent.change(getControls().maxInput, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset (scale bounds)' }));
    expect(getControls().maxInput.value).toBe('5');

    fireEvent.change(getControls().maxInput, { target: { value: '7' } });
    mocks.isEditMode = false;
    rerender(sectionWith(annotations));
    expect(screen.getByText('5')).toBeTruthy();
  });

  it.each([
    { typed: '5', result: 'succeeds', saveEnabled: true },
    { typed: '5', result: 'fails', saveEnabled: false },
    { typed: '8', result: 'succeeds', saveEnabled: true },
    { typed: '8', result: 'fails', saveEnabled: true },
  ])(
    'keeps $typed typed over 5 while a save of 7 is running that $result',
    async ({ typed, result, saveEnabled }) => {
      let finishSave = () => {};
      mocks.patch.mockReturnValue(
        new Promise((resolve, reject) => {
          finishSave = () =>
            result === 'succeeds'
              ? resolve(makeKservice({ 'autoscaling.knative.dev/max-scale': '7' }, 2))
              : reject(new Error('denied'));
        })
      );
      render(sectionWith({ 'autoscaling.knative.dev/max-scale': '5' }, 1));

      const { maxInput, saveButton } = getControls();
      fireEvent.change(maxInput, { target: { value: '7' } });
      fireEvent.click(saveButton);
      expect(saveButton.textContent).toBe('Saving…');
      fireEvent.change(maxInput, { target: { value: typed } });
      finishSave();
      await waitFor(() => expect(saveButton.textContent).toBe('Save'));

      expect(maxInput.value).toBe(typed);
      expect(saveButton.disabled).toBe(!saveEnabled);
    }
  );
});
