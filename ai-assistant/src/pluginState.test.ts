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

/**
 * Regression tests for: "the AI panel opens automatically without clicking it".
 *
 * Root cause: pluginState.tsx was initialising isUIPanelOpen from the stored
 * config (`conf?.isUIPanelOpen ?? false`), and setIsUIPanelOpen was persisting
 * the state back to pluginStore. So if the user had the panel open when they
 * last visited, it would auto-open on the next page load and immediately start
 * a diagnosis cycle visible to the user.
 *
 * Fix: isUIPanelOpen always starts as false (the useState initialiser no longer
 * reads from conf) and setIsUIPanelOpen no longer writes to pluginStore.
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks for pluginState.tsx dependencies
// ---------------------------------------------------------------------------

const mockStoreUpdate = vi.fn();
const mockStoreData: Record<string, unknown> = {};
const mockCluster = { current: 'alpha' };
const mockAdminSettings = vi.hoisted(() => ({}));
const aiTools = vi.hoisted(() => ({
  effective: undefined as unknown,
  initialize: vi.fn(async (settings: any) => settings?.enabledTools ?? []),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: { useCluster: () => mockCluster.current },
  Utils: { getCluster: () => mockCluster.current },
  ConfigStore: class {
    get() {
      return mockStoreData;
    }
    update(patch: Record<string, unknown>) {
      mockStoreUpdate(patch);
    }
    useConfig() {
      return () => mockStoreData;
    }
  },
  Settings: {
    get: (_plugin: string, key: string, cluster: string) => {
      if (key === 'previewEnabled') return cluster === 'beta';
      if (key === 'enabledTools') return aiTools.effective;
      return undefined;
    },
    getSource: () => 'disabled',
    isHidden: () => false,
    isDisabled: () => false,
    validateForPlugin: (_plugin: string, settings: unknown) => ({
      valid: true,
      settings,
      errors: [],
    }),
  },
}));

vi.mock('@headlamp-k8s/ai-common/tools/catalog/discoverTools', () => ({
  getAllAvailableToolsIncludingMCP: async () => [],
  initializeToolsState: aiTools.initialize,
}));

vi.mock('@headlamp-k8s/ai-common/providers/savedConfigs', () => ({}));
vi.mock('@headlamp-k8s/ai-ui/components/settings/DeveloperSettings', () => ({}));
vi.mock('@headlamp-k8s/ai-ui/components/settings/MCPSettings', () => ({}));

vi.mock('use-between', () => ({
  useBetween: (fn: () => unknown) => fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({ adminSettings: mockAdminSettings }),
}));

// Import AFTER mocks are declared
const { useGlobalState, usePluginConfig } = await import('./pluginState');

describe('usePluginConfig', () => {
  beforeEach(() => {
    mockCluster.current = 'alpha';
    aiTools.effective = undefined;
  });

  it('resolves settings again when the active cluster changes', () => {
    const { result, rerender } = renderHook(() => usePluginConfig());
    expect(result.current.previewEnabled).toBe(false);

    mockCluster.current = 'beta';
    rerender();

    expect(result.current.previewEnabled).toBe(true);
  });

  it('keeps an identical effective settings snapshot stable across rerenders', () => {
    const { result, rerender } = renderHook(() => usePluginConfig());
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});

describe('isUIPanelOpen — always starts closed', () => {
  beforeEach(() => {
    mockStoreUpdate.mockClear();
  });

  it('is false on first render when store has no isUIPanelOpen field', async () => {
    delete mockStoreData.isUIPanelOpen;
    const { result } = renderHook(() => useGlobalState());
    await waitFor(() => expect(result.current.toolsInitialized).toBe(true));
    expect(result.current.isUIPanelOpen).toBe(false);
  });

  it('is false even when store has isUIPanelOpen: true', async () => {
    // Regression: previously conf?.isUIPanelOpen ?? false would return true here,
    // causing the panel to auto-open on page load.
    mockStoreData.isUIPanelOpen = true;
    const { result } = renderHook(() => useGlobalState());
    await waitFor(() => expect(result.current.toolsInitialized).toBe(true));
    expect(result.current.isUIPanelOpen).toBe(false);
  });
});

it('initializes tools from effective settings without persisting a managed default', async () => {
  aiTools.effective = [];
  aiTools.initialize.mockClear();
  mockStoreUpdate.mockClear();
  delete mockStoreData.enabledTools;

  const { result } = renderHook(() => useGlobalState());
  await waitFor(() => expect(result.current.toolsInitialized).toBe(true));

  expect(aiTools.initialize.mock.calls.at(-1)?.[0]).toEqual(
    expect.objectContaining({ enabledTools: [] })
  );
  expect(result.current.enabledTools).toEqual([]);
  expect(
    mockStoreUpdate.mock.calls.some(([patch]) =>
      Object.prototype.hasOwnProperty.call(patch, 'enabledTools')
    )
  ).toBe(false);
});

describe('setIsUIPanelOpen — does not persist to store', () => {
  beforeEach(() => {
    mockStoreUpdate.mockClear();
    delete mockStoreData.isUIPanelOpen;
  });

  it('does not call pluginStore.update when panel is opened', async () => {
    const { result } = renderHook(() => useGlobalState());
    await waitFor(() => expect(result.current.toolsInitialized).toBe(true));

    act(() => {
      result.current.setIsUIPanelOpen(true);
    });

    // Regression: previously this would call pluginStore.update({ isUIPanelOpen: true }),
    // causing the panel to auto-open on the next page load.
    const updateCallsWithPanelState = mockStoreUpdate.mock.calls.filter(([patch]) =>
      Object.prototype.hasOwnProperty.call(patch, 'isUIPanelOpen')
    );
    expect(updateCallsWithPanelState).toHaveLength(0);
  });

  it('updates React state when panel is opened', async () => {
    const { result } = renderHook(() => useGlobalState());
    await waitFor(() => expect(result.current.toolsInitialized).toBe(true));

    act(() => {
      result.current.setIsUIPanelOpen(true);
    });

    expect(result.current.isUIPanelOpen).toBe(true);
  });
});
