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

import { describe, expect, it } from 'vitest';
import { DEFAULT_SKILLS_CONFIG } from '../config';
import { createMockSkillManager } from './MockSkillManager';

const cfg = DEFAULT_SKILLS_CONFIG;

describe('MockSkillManager', () => {
  describe('loadAllSkills', () => {
    it('resolves with an empty array by default', async () => {
      const mgr = createMockSkillManager();
      expect(await mgr.loadAllSkills(cfg)).toEqual([]);
    });

    it('throws when throwOnLoad is true', async () => {
      const mgr = createMockSkillManager({ throwOnLoad: true });
      await expect(mgr.loadAllSkills(cfg)).rejects.toThrow('MockSkillManager: load failed');
    });
  });

  describe('getRoutedSkillsPromptText', () => {
    it('returns empty string by default', async () => {
      const mgr = createMockSkillManager();
      expect(await mgr.getRoutedSkillsPromptText('show pods', cfg)).toBe('');
    });

    it('returns the configured skillPrompt for any query', async () => {
      const mgr = createMockSkillManager({ skillPrompt: '\n## Skill: debug\n...' });
      expect(await mgr.getRoutedSkillsPromptText('debug pods', cfg)).toBe('\n## Skill: debug\n...');
    });

    it('throws when throwOnRoute is true', async () => {
      const mgr = createMockSkillManager({ throwOnRoute: true });
      await expect(mgr.getRoutedSkillsPromptText('q', cfg)).rejects.toThrow(
        'MockSkillManager: route failed'
      );
    });

    it('calls onRoute spy with the query string', async () => {
      const queries: string[] = [];
      const mgr = createMockSkillManager({ onRoute: q => queries.push(q) });
      await mgr.getRoutedSkillsPromptText('show deployments', cfg);
      await mgr.getRoutedSkillsPromptText('list pods', cfg);
      expect(queries).toEqual(['show deployments', 'list pods']);
    });

    it('onRoute is optional — no spy does not throw', async () => {
      const mgr = createMockSkillManager();
      await expect(mgr.getRoutedSkillsPromptText('q', cfg)).resolves.not.toThrow();
    });
  });
});
