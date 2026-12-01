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

import { ConfigStore } from '@kinvolk/headlamp-plugin/lib';

export const PLUGIN_NAME = '@headlamp-k8s/velero';
/** Default namespace where Velero Schedule and Backup CRs are expected. */
export const DEFAULT_VELERO_NAMESPACE = 'velero';

/** Plugin settings persisted in Headlamp (Settings → Plugins → Velero). */
export interface VeleroPluginConfig {
  veleroNamespace?: string;
}

export function getConfigStore(): ConfigStore<VeleroPluginConfig> {
  return new ConfigStore<VeleroPluginConfig>(PLUGIN_NAME);
}

/** Resolves the Velero namespace from plugin config, falling back to {@link DEFAULT_VELERO_NAMESPACE}. */
export function getVeleroNamespace(config?: VeleroPluginConfig): string {
  const namespace = config?.veleroNamespace?.trim();
  return namespace || DEFAULT_VELERO_NAMESPACE;
}

/** React hook returning the configured Velero namespace for the current Headlamp session. */
export function useVeleroNamespace(): string {
  const configStore = getConfigStore();
  const usePluginConfig = configStore.useConfig();
  const config = usePluginConfig();

  return getVeleroNamespace(config);
}
