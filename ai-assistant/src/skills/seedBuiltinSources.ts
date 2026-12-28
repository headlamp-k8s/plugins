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

import {
  type BuiltinSkillSourceState,
  createAksSkillsSource,
  reconcileBuiltinSkillSources,
} from '@headlamp-k8s/ai-common/skills/builtinSources';
import { getSkillsConfig, getSkillSourceIdentity } from '@headlamp-k8s/ai-common/skills/config';
import type { SkillSource } from '@headlamp-k8s/ai-common/skills/SkillLoader';
import { isAksDesktopHost } from '@headlamp-k8s/ai-ui/mcp/host';
import { Headlamp } from '@kinvolk/headlamp-plugin/lib';
import { pluginStore } from '../pluginState';

/** @returns Skill sources the current desktop host preconfigures. */
function getBuiltinSourcesForHost(
  previouslySeeded: BuiltinSkillSourceState | undefined
): SkillSource[] {
  const source = createAksSkillsSource();
  const aksHost = isAksDesktopHost(Headlamp.prototype.getProductName());
  if (!aksHost && !previouslySeeded?.[getSkillSourceIdentity(source)]) return [];
  return [source];
}

/** Preconfigures host-provided skill sources and keeps their pinned refs current. */
export function seedBuiltinSkillSources(): void {
  try {
    const stored = pluginStore.get();
    const builtinSources = getBuiltinSourcesForHost(stored?.seededBuiltinSkillSources);
    if (builtinSources.length === 0) return;

    const result = reconcileBuiltinSkillSources(
      getSkillsConfig(stored),
      builtinSources,
      stored?.seededBuiltinSkillSources
    );
    if (!result.changed) return;

    pluginStore.update({
      skills: result.config,
      seededBuiltinSkillSources: result.state,
    });
  } catch (error) {
    console.error('Error preconfiguring built-in skill sources:', error);
  }
}
