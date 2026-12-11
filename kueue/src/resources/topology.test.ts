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
import {
  getTopologyNodeLabels,
  renderTopologyLevel,
  renderTopologyLevelsCount,
  renderTopologyLevelsSummary,
} from './topologyFormatters';

describe('Topology formatters', () => {
  describe('renderTopologyLevel', () => {
    it('formats single topology level from nodeLabel', () => {
      expect(
        renderTopologyLevel({
          nodeLabel: 'topology.kubernetes.io/rack',
        })
      ).toBe('topology.kubernetes.io/rack');
    });

    it('returns dash fallback for empty or missing level', () => {
      expect(renderTopologyLevel(null)).toBe('-');
      expect(renderTopologyLevel(undefined)).toBe('-');
      expect(renderTopologyLevel({ nodeLabel: '' })).toBe('-');
    });
  });

  describe('renderTopologyLevelsSummary', () => {
    it('formats hierarchy chain with arrow separators from nodeLabels', () => {
      const levels = [
        { nodeLabel: 'topology.kubernetes.io/rack' },
        { nodeLabel: 'topology.kubernetes.io/block' },
        { nodeLabel: 'kubernetes.io/hostname' },
      ];
      expect(renderTopologyLevelsSummary(levels)).toBe(
        'topology.kubernetes.io/rack → topology.kubernetes.io/block → kubernetes.io/hostname'
      );
    });

    it('returns dash fallback for empty or undefined levels array', () => {
      expect(renderTopologyLevelsSummary([])).toBe('-');
      expect(renderTopologyLevelsSummary(null)).toBe('-');
      expect(renderTopologyLevelsSummary(undefined)).toBe('-');
    });
  });

  describe('renderTopologyLevelsCount', () => {
    it('returns total count of levels', () => {
      expect(
        renderTopologyLevelsCount([
          { nodeLabel: 'topology.kubernetes.io/rack' },
          { nodeLabel: 'kubernetes.io/hostname' },
        ])
      ).toBe(2);
      expect(renderTopologyLevelsCount([])).toBe(0);
      expect(renderTopologyLevelsCount(undefined)).toBe(0);
    });
  });

  describe('getTopologyNodeLabels', () => {
    it('extracts list of non-empty node labels', () => {
      expect(
        getTopologyNodeLabels([
          { nodeLabel: 'topology.kubernetes.io/rack' },
          { nodeLabel: 'topology.kubernetes.io/block' },
          { nodeLabel: 'kubernetes.io/hostname' },
        ])
      ).toEqual([
        'topology.kubernetes.io/rack',
        'topology.kubernetes.io/block',
        'kubernetes.io/hostname',
      ]);
    });

    it('returns empty array when levels are missing', () => {
      expect(getTopologyNodeLabels([])).toEqual([]);
      expect(getTopologyNodeLabels(null)).toEqual([]);
    });
  });
});
