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

import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import { useEffect, useState } from 'react';

export const extensionApiVersion = 'extensions.agents.x-k8s.io/v1beta1';

interface ClusterDiscovery {
  selection: string;
  resources: ReadonlySet<string> | null;
}

export function clusterSelection(clusters: string[]) {
  return [...clusters].sort().join('+');
}

async function discoverExtensions(cluster: string): Promise<ReadonlySet<string>> {
  try {
    // API discovery works without permission to list CustomResourceDefinitions.
    const list: { resources: { name: string }[] } = await ApiProxy.request(
      `/apis/${extensionApiVersion}`,
      { cluster },
      false
    );
    return new Set(list.resources.map(resource => resource.name));
  } catch (error) {
    if ((error as { status?: number } | undefined)?.status === 404) {
      return new Set();
    }
    throw error;
  }
}

export function useExtensionDiscovery(selection: string) {
  const [discovery, setDiscovery] = useState<ClusterDiscovery>();

  useEffect(() => {
    setDiscovery(undefined);
    if (!selection) return;
    let current = true;

    const publish = (resources: ReadonlySet<string> | null) => {
      if (current) setDiscovery({ selection, resources });
    };

    Promise.all(selection.split('+').map(discoverExtensions)).then(
      discovered => {
        // Lists query all selected clusters, so only enable resources common to them.
        const available = [...discovered[0]].filter(name =>
          discovered.every(names => names.has(name))
        );
        publish(new Set(available));
      },
      () => publish(null)
    );

    return () => {
      current = false;
    };
  }, [selection]);

  return discovery?.selection === selection ? discovery : undefined;
}
