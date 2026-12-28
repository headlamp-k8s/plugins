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

import { afterEach, expect, it, vi } from 'vitest';
import { isAksDesktopHost } from './host';

afterEach(() => {
  if (typeof window !== 'undefined') delete window.desktopApi;
  vi.unstubAllGlobals();
});

it('detects AKS Desktop through its configured product name', () => {
  window.desktopApi = {} as typeof window.desktopApi;
  expect(isAksDesktopHost('AKS desktop')).toBe(true);
});

it.each(['  aks Desktop ', 'AKS-Desktop', 'AKS - Desktop'])(
  'normalizes product-name casing and separators: %s',
  productName => {
    window.desktopApi = {} as typeof window.desktopApi;
    expect(isAksDesktopHost(productName)).toBe(true);
  }
);

it('preserves the legacy marker fallback when a product name is supplied', () => {
  window.desktopApi = {
    registerAKSCluster: () => undefined,
  } as unknown as typeof window.desktopApi;
  expect(isAksDesktopHost('Headlamp')).toBe(true);
});

it('rejects invalid product-name separators', () => {
  window.desktopApi = {} as typeof window.desktopApi;
  expect(isAksDesktopHost('AKS_Desktop')).toBe(false);
});

it('is false without a desktop bridge', () => {
  expect(isAksDesktopHost('AKS desktop')).toBe(false);
});

it('is false for another desktop product', () => {
  window.desktopApi = {} as unknown as typeof window.desktopApi;
  expect(isAksDesktopHost('Headlamp')).toBe(false);
});

it('preserves the legacy no-argument marker fallback', () => {
  window.desktopApi = {
    registerAKSCluster: () => undefined,
  } as unknown as typeof window.desktopApi;
  expect(isAksDesktopHost()).toBe(true);
});

it('rejects an invalid legacy marker when no product name is supplied', () => {
  window.desktopApi = {
    registerAKSCluster: 'unsupported',
  } as unknown as typeof window.desktopApi;
  expect(isAksDesktopHost()).toBe(false);
});

it('is false when window is unavailable', () => {
  vi.stubGlobal('window', undefined);
  expect(isAksDesktopHost('AKS desktop')).toBe(false);
});
