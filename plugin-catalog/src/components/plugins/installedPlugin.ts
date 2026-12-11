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

import { PluginManager } from '@kinvolk/headlamp-plugin/lib';

type InstalledPlugin = {
  folderName: string;
  pluginName: string;
  repoName?: string | null;
  artifacthubURL?: string | null;
  artifacthubVersion?: string | null;
};

export async function listInstalledPlugins(): Promise<InstalledPlugin[]> {
  // The SDK declares a record, but the desktop plugin manager returns an array.
  const plugins = await PluginManager.list();
  return Array.isArray(plugins) ? plugins : [];
}

export function findInstalledPlugin(
  plugins: readonly InstalledPlugin[],
  repoName: string,
  packageName: string
): InstalledPlugin | undefined {
  if (!repoName) return undefined;
  const url = `https://artifacthub.io/packages/headlamp/${repoName}/${packageName}`;

  return plugins.find(plugin => {
    if (plugin.artifacthubURL) {
      return plugin.artifacthubURL === url || plugin.artifacthubURL.startsWith(`${url}/`);
    }
    return plugin.repoName === repoName && plugin.folderName === packageName;
  });
}
