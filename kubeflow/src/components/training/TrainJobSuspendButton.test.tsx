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

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TrainJobSuspendButton } from './TrainJobSuspendButton';

const { clusterAction } = vi.hoisted(() => ({ clusterAction: vi.fn() }));

// The plugin build maps this module to Headlamp's own copy, where clusterAction exists only here.
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  clusterAction,
  useTranslation: () => ({ t: (key: string) => key.replace('kubeflow|', '') }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  ActionButton: ({ description, onClick }: any) => <button onClick={onClick}>{description}</button>,
  ConfirmDialog: ({ open, confirmLabel, onConfirm }: any) =>
    open ? <button onClick={onConfirm}>{`Confirm ${confirmLabel}`}</button> : null,
}));

vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: '/trainjob' }) }));

describe('TrainJobSuspendButton', () => {
  beforeEach(() => {
    clusterAction.mockReset();
  });

  it.each([
    ['Suspend', false],
    ['Resume', true],
  ])('sends the %s request after confirmation', async (label, suspended) => {
    const item: any = { suspended, metadata: { name: 'train' }, patch: vi.fn() };
    render(<TrainJobSuspendButton item={item} />);

    fireEvent.click(screen.getByText(label));
    expect(clusterAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText(`Confirm ${label}`));
    expect(clusterAction).toHaveBeenCalledTimes(1);
    await clusterAction.mock.calls[0][0]();
    expect(item.patch).toHaveBeenCalledWith({ spec: { suspend: !suspended } });
  });
});
