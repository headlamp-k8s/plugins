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
 * Identifies which desktop distribution the plugin is running inside.
 *
 * Headlamp exposes the configured product name through its plugin API, so
 * downstream hosts do not need vendor-specific preload markers.
 *
 * `productName` is the preferred identity source. When omitted, the legacy
 * preload marker remains available to callers using the previous helper API.
 *
 * @param productName - Name configured by the current Headlamp product.
 * @returns Whether the plugin is running inside AKS Desktop.
 */
export function isAksDesktopHost(productName?: string): boolean {
  if (typeof window === 'undefined') return false;
  const desktopApi = window.desktopApi as { registerAKSCluster?: unknown } | undefined;
  if (!desktopApi) return false;
  if (productName !== undefined) {
    return productName.trim().toLocaleLowerCase() === 'aks desktop';
  }
  return typeof desktopApi.registerAKSCluster === 'function';
}
