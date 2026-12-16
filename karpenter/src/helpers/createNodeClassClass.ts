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

import { makeCustomResourceClass } from '@kinvolk/headlamp-plugin/lib/lib/k8s/crd';

// Create the NodeClass resource class with the specified configuration
export function createNodeClassClass(config) {
  const NodeClass = makeCustomResourceClass({
    apiInfo: [
      {
        group: config.group,
        version: config.version,
      },
    ],
    isNamespaced: false,
    singularName: config.singularName,
    pluralName: config.pluralName,
    kind: config.kind,
    customResourceDefinition: {
      getMainAPIGroup: () => [config.group, config.version],
    } as any,
  });

  return class extends NodeClass {
    static get detailsRoute() {
      return config.detailsRoute;
    }

    // Ensure correct API version format
    static get apiVersion() {
      return `${config.group}/${config.version}`;
    }

    static get pluralName() {
      return config.pluralName;
    }

    static get kind() {
      return config.kind;
    }

    static getMainAPIGroup() {
      return [config.group, config.version];
    }
  };
}
