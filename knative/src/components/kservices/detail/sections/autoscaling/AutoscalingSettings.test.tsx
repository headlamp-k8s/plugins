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
import AutoscalingSettings from './AutoscalingSettings';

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
    specNumOrClear: helpers.specNumOrClear,
  };
});

/**
 * Builds a Knative Service whose revision template has the given annotations.
 *
 * @param annotations - The template annotations.
 * @param containerConcurrency - The template's hard limit, if it has one.
 * @param generation - The Service's generation, which the cluster raises on every spec change.
 * @returns The Knative Service, with a mocked `patch`.
 */
function makeKservice(
  annotations: Record<string, string>,
  containerConcurrency?: number,
  generation = 1
): KService {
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
          containerConcurrency,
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
 * @param containerConcurrency - The template's hard limit, if it has one.
 * @returns The target input and the Save button.
 */
function renderSection(annotations: Record<string, string>, containerConcurrency?: number) {
  render(
    <AutoscalingSettings
      cluster="cluster-a"
      kservice={makeKservice(annotations, containerConcurrency)}
      defaults={null}
    />
  );
  const targetInput = screen.getAllByRole('spinbutton')[0] as HTMLInputElement;
  const saveButton = screen.getByRole('button', { name: 'Save autoscaling' }) as HTMLButtonElement;
  return { targetInput, saveButton };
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

describe('AutoscalingSettings metric clearing', () => {
  it('sends a null metric annotation when an existing metric is unset', async () => {
    const { saveButton } = renderSection({
      'autoscaling.knative.dev/metric': 'rps',
      'autoscaling.knative.dev/target': '100',
    });

    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: /Unset/ }));

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    const annotations = savedAnnotations();
    expect(annotations['autoscaling.knative.dev/metric']).toBeNull();
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/target');
  });

  it('omits the metric annotation when it was never set and stays unset', async () => {
    const { targetInput, saveButton } = renderSection({ 'autoscaling.knative.dev/target': '100' });

    fireEvent.change(targetInput, { target: { value: '90' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    expect(savedAnnotations()).not.toHaveProperty('autoscaling.knative.dev/metric');
  });
});

describe('AutoscalingSettings target clearing', () => {
  it('sends a null target annotation when an existing target is cleared', async () => {
    const { targetInput, saveButton } = renderSection({
      'autoscaling.knative.dev/metric': 'concurrency',
      'autoscaling.knative.dev/target': '80',
    });

    expect(targetInput.value).toBe('80');

    fireEvent.change(targetInput, { target: { value: '' } });

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    const annotations = savedAnnotations();
    expect(annotations['autoscaling.knative.dev/target']).toBeNull();
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/metric');
  });

  it('keeps the target field editable and clearable when no metric annotation is set', async () => {
    const { targetInput, saveButton } = renderSection({
      'autoscaling.knative.dev/target': '80',
    });

    expect(targetInput.disabled).toBe(false);

    fireEvent.change(targetInput, { target: { value: '' } });

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    const annotations = savedAnnotations();
    expect(annotations['autoscaling.knative.dev/target']).toBeNull();
    expect(annotations).not.toHaveProperty('autoscaling.knative.dev/metric');
  });

  it('omits the target annotation when it was never set and stays blank', async () => {
    const { saveButton } = renderSection({ 'autoscaling.knative.dev/metric': 'concurrency' });

    fireEvent.change(screen.getAllByRole('spinbutton')[1], { target: { value: '70' } });

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    expect(savedAnnotations()).not.toHaveProperty('autoscaling.knative.dev/target');
  });

  it('still rejects malformed non-empty target values', async () => {
    const { targetInput, saveButton } = renderSection({
      'autoscaling.knative.dev/metric': 'concurrency',
      'autoscaling.knative.dev/target': '80',
    });

    fireEvent.change(targetInput, { target: { value: '-5' } });

    await waitFor(() => expect(saveButton.disabled).toBe(true));
    expect(screen.getByText('Fix invalid inputs')).toBeTruthy();
  });

  it('rejects a zero target instead of treating it as a clear', async () => {
    const { targetInput, saveButton } = renderSection({
      'autoscaling.knative.dev/metric': 'concurrency',
      'autoscaling.knative.dev/target': '80',
    });

    fireEvent.change(targetInput, { target: { value: '0' } });

    await waitFor(() => expect(saveButton.disabled).toBe(true));
  });
});

describe('AutoscalingSettings utilization and hard limit clearing', () => {
  it('sends a null target utilization annotation when an existing one is cleared', async () => {
    const { saveButton } = renderSection({
      'autoscaling.knative.dev/target-utilization-percentage': '70',
    });

    fireEvent.change(screen.getAllByRole('spinbutton')[1], { target: { value: '' } });

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    expect(savedAnnotations()['autoscaling.knative.dev/target-utilization-percentage']).toBeNull();
  });

  it('sends a null hard limit when an existing one is cleared', async () => {
    const { saveButton } = renderSection({}, 2);

    fireEvent.change(screen.getAllByRole('spinbutton')[2], { target: { value: '' } });

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    expect(mocks.patch.mock.calls[0][0].spec.template.spec.containerConcurrency).toBeNull();
  });
});

describe('AutoscalingSettings external updates', () => {
  /**
   * Builds the section for the given settings. Rendering it again with other settings acts like a
   * cluster update that arrives while the page is open.
   *
   * @param annotations - The template annotations now in the cluster.
   * @param containerConcurrency - The template's hard limit, if it has one.
   * @param generation - The Service's generation.
   * @returns The section element.
   */
  function sectionWith(
    annotations: Record<string, string>,
    containerConcurrency?: number,
    generation?: number
  ) {
    return (
      <AutoscalingSettings
        cluster="cluster-a"
        kservice={makeKservice(annotations, containerConcurrency, generation)}
        defaults={null}
      />
    );
  }

  /**
   * Finds the controls the tests use.
   *
   * @returns The target, utilization and hard limit inputs and the Save button.
   */
  function getControls() {
    const [targetInput, utilInput, hardInput] = screen.getAllByRole(
      'spinbutton'
    ) as HTMLInputElement[];
    const saveButton = screen.getByRole('button', {
      name: 'Save autoscaling',
    }) as HTMLButtonElement;
    return { targetInput, utilInput, hardInput, saveButton };
  }

  it('shows settings that were changed outside the page', () => {
    mocks.isEditMode = false;
    const { rerender } = render(sectionWith({ 'autoscaling.knative.dev/target': '80' }, 2));
    expect(screen.getByText('80')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();

    rerender(sectionWith({ 'autoscaling.knative.dev/target': '90' }, 4));

    expect(screen.getByText('90')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
  });

  it('leaves externally added settings out of the patch when only the target is edited', async () => {
    const { rerender } = render(sectionWith({}));
    rerender(sectionWith({ 'autoscaling.knative.dev/target-utilization-percentage': '70' }, 4));

    const { targetInput, saveButton } = getControls();
    fireEvent.change(targetInput, { target: { value: '50' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());

    expect(savedAnnotations()).toEqual({ 'autoscaling.knative.dev/target': '50' });
    expect(mocks.patch.mock.calls[0][0].spec.template).not.toHaveProperty('spec');
  });

  it('keeps an unsaved edit while untouched fields follow the cluster', () => {
    const { rerender } = render(sectionWith({}, 2));
    fireEvent.change(getControls().targetInput, { target: { value: '50' } });

    rerender(sectionWith({ 'autoscaling.knative.dev/target-utilization-percentage': '70' }, 4));

    const { targetInput, utilInput, hardInput } = getControls();
    expect(targetInput.value).toBe('50');
    expect(utilInput.value).toBe('70');
    expect(hardInput.value).toBe('4');
  });

  it('keeps the edit when saving fails', async () => {
    mocks.patch.mockRejectedValue(new Error('denied'));
    render(sectionWith({ 'autoscaling.knative.dev/target': '80' }));

    const { targetInput, saveButton } = getControls();
    fireEvent.change(targetInput, { target: { value: '50' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.notifyError).toHaveBeenCalled());
    await waitFor(() => expect(saveButton.disabled).toBe(false));

    expect(targetInput.value).toBe('50');
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps showing the saved hard limit until the cluster update arrives', async () => {
    mocks.patch.mockResolvedValue(makeKservice({}, 4, 2));
    const { rerender } = render(sectionWith({}, 2, 1));

    const { hardInput, saveButton } = getControls();
    expect(saveButton.disabled).toBe(true);
    fireEvent.change(hardInput, { target: { value: '4' } });
    fireEvent.click(saveButton);
    await waitFor(() => expect(mocks.notifySuccess).toHaveBeenCalled());

    rerender(sectionWith({}, 2, 1));
    expect(getControls().hardInput.value).toBe('4');
    expect(getControls().saveButton.disabled).toBe(true);

    rerender(sectionWith({}, 8, 3));
    expect(getControls().hardInput.value).toBe('8');
  });

  it('keeps the old value typed back while a save is running', async () => {
    let finishSave = () => {};
    mocks.patch.mockReturnValue(
      new Promise(resolve => {
        finishSave = () => resolve(makeKservice({}, 4, 2));
      })
    );
    render(sectionWith({}, 2, 1));

    const { hardInput, saveButton } = getControls();
    fireEvent.change(hardInput, { target: { value: '4' } });
    fireEvent.click(saveButton);
    fireEvent.change(hardInput, { target: { value: '2' } });
    finishSave();
    await waitFor(() => expect(mocks.notifySuccess).toHaveBeenCalled());

    await waitFor(() => expect(saveButton.disabled).toBe(false));
    expect(hardInput.value).toBe('2');
  });
});
