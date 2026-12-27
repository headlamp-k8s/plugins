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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotebookClass } from '../../resources/notebook';
import { NotebookStartStopButton } from './NotebookStartStopButton';

const state = vi.hoisted(() => ({
  allowed: true,
  authVerb: '',
  actions: [] as { callback: () => Promise<unknown>; options: Record<string, string> }[],
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  clusterAction: (callback: any, options: any) => state.actions.push({ callback, options }),
  useTranslation: () => ({
    t: (key: string, values: Record<string, string> = {}) =>
      key.replace(/{{(\w+)}}/g, (_match, name) => values[name]),
  }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/k8s/cluster', () => ({
  KubeObject: class {
    patch = vi.fn().mockResolvedValue({});
    constructor(public jsonData: any) {}
    get metadata() {
      return this.jsonData.metadata;
    }
  },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  ActionButton: ({ description, onClick }: any) => <button onClick={onClick}>{description}</button>,
  AuthVisible: ({ authVerb, children }: any) => {
    state.authVerb = authVerb;
    return state.allowed ? children : null;
  },
  ConfirmDialog: ({ open, description, confirmLabel, handleClose, onConfirm }: any) =>
    open ? (
      <div role="dialog">
        <p>{description}</p>
        <button onClick={handleClose}>No</button>
        <button onClick={onConfirm}>{`Confirm ${confirmLabel}`}</button>
      </div>
    ) : null,
}));

vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: '/notebook' }) }));

function notebook(annotations?: Record<string, string>) {
  return new NotebookClass({ metadata: { name: 'gpu-lab', annotations } } as any);
}

describe('NotebookStartStopButton', () => {
  beforeEach(() => {
    state.allowed = true;
    state.actions = [];
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00.123Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stops a running notebook after confirmation', async () => {
    const item = notebook();
    render(<NotebookStartStopButton item={item} />);

    fireEvent.click(screen.getByText('Stop'));
    expect(state.actions).toHaveLength(0);
    expect(screen.getByRole('dialog').textContent).toContain('stop notebook gpu-lab?');

    fireEvent.click(screen.getByText('Confirm Stop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(state.actions[0].options.startMessage).toBe('Stopping notebook gpu-lab...');

    await state.actions[0].callback();
    expect(item.patch).toHaveBeenCalledWith({
      metadata: { annotations: { 'kubeflow-resource-stopped': '2026-12-27T10:00:00Z' } },
    });
  });

  it.each(['2026-12-27T09:00:00Z', ''])(
    'starts a notebook stopped with the value "%s" by removing the annotation',
    async value => {
      const item = notebook({ 'kubeflow-resource-stopped': value });
      render(<NotebookStartStopButton item={item} />);

      fireEvent.click(screen.getByText('Start'));
      fireEvent.click(screen.getByText('Confirm Start'));
      await state.actions[0].callback();

      expect(item.patch).toHaveBeenCalledWith({
        metadata: { annotations: { 'kubeflow-resource-stopped': null } },
      });
    }
  );

  it('changes nothing when the dialog is closed', () => {
    render(<NotebookStartStopButton item={notebook()} />);
    fireEvent.click(screen.getByText('Stop'));
    fireEvent.click(screen.getByText('No'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(state.actions).toHaveLength(0);
  });

  it('is hidden from users who may not patch the notebook', () => {
    state.allowed = false;
    render(<NotebookStartStopButton item={notebook()} />);
    expect(state.authVerb).toBe('patch');
    expect(screen.queryByText('Stop')).toBeNull();
  });
});
