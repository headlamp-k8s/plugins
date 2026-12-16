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

import type { PluginInfo } from '@kinvolk/headlamp-plugin/lib/plugin/pluginsSlice';
import { useSelector } from 'react-redux';

type PluginState = {
  plugins?: {
    loaded: boolean;
    pluginSettings: Pick<PluginInfo, 'name' | 'isEnabled' | 'isCompatible' | 'isLoaded'>[];
  };
};

export function selectCatalogMode(state: PluginState): 'loading' | 'aks' | 'headlamp' {
  if (!state.plugins?.loaded) return 'loading';
  return state.plugins.pluginSettings.some(
    plugin =>
      plugin.name === 'aks-desktop' &&
      plugin.isEnabled !== false &&
      plugin.isCompatible === true &&
      plugin.isLoaded === true
  )
    ? 'aks'
    : 'headlamp';
}

export function useCatalogMode() {
  return useSelector(selectCatalogMode);
}

const aksOptimizedPlugins = ['headlamp_flux', 'headlamp_cert-manager', 'headlamp_keda'];

export function isAksOptimizedPlugin(plugin: {
  normalized_name: string;
  repository?: { name: string };
}): boolean {
  return (
    plugin.repository?.name === 'headlamp-plugins' &&
    aksOptimizedPlugins.includes(plugin.normalized_name)
  );
}
