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

// One shared watch set feeding both the embedded live graph and the
// sub-resources table, so they can never disagree.
import { KubeObject } from '@kinvolk/headlamp-plugin/lib/k8s/cluster';
import {
  SubResourceCollectors,
  useCollectedSubResources,
} from '../components/instances/subResourceCollectors';
import SubResourcesSection from '../components/instances/SubResourcesSection';
import { KroInstance } from '../resources/instance';
import { ResourceGraphDefinition } from '../resources/resourceGraphDefinition';
import InstanceGraphSection from './InstanceGraphSection';

export default function LiveInstanceSections(props: {
  rgd: ResourceGraphDefinition;
  instance: KubeObject<KroInstance>;
}) {
  const { rgd, instance } = props;
  const { items, errors, onItems } = useCollectedSubResources();

  return (
    <>
      <SubResourceCollectors rgd={rgd} instance={instance} onItems={onItems} />
      <InstanceGraphSection rgd={rgd} instance={instance} items={items} />
      <SubResourcesSection
        rgd={rgd}
        instance={instance}
        itemsOverride={items}
        errorsOverride={errors}
      />
    </>
  );
}
