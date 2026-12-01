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

import { Box, Tooltip, Typography } from '@mui/material';
import React from 'react';
import type { NodeSelector } from '../../resources';

/**
 * Props for the NodeSelectorSummary component.
 */
export interface NodeSelectorSummaryProps {
  /** The target node selector specification to summarize compactly. */
  selector?: NodeSelector;
}

/**
 * Generates a concise single-line summary string representing a node selector.
 *
 * @param selector - The NodeSelector object to inspect.
 * @returns Human-readable summary string (e.g., 'All Nodes', 'tier=frontend', '2 Lbls, 1 Exprs').
 */
export function getNodeSelectorSummaryText(selector?: NodeSelector): string {
  const labels = selector?.matchLabels;
  const exprs = selector?.matchExpressions;
  const numLabels = labels ? Object.keys(labels).length : 0;
  const numExprs = exprs ? exprs.length : 0;

  if (numLabels === 0 && numExprs === 0) {
    return 'All Nodes';
  }

  if (numLabels === 1 && numExprs === 0) {
    const key = Object.keys(labels!)[0];
    return `${key}=${labels![key]}`;
  }

  const parts: string[] = [];
  if (numLabels > 0) parts.push(`${numLabels} Lbls`);
  if (numExprs > 0) parts.push(`${numExprs} Exprs`);
  return parts.join(', ');
}

/**
 * Renders a compact, scannable chip/text for table columns with a full JSON tooltip on hover.
 *
 * @param props - Component props containing the node selector.
 * @returns Rendered JSX element with tooltip.
 */
export default function NodeSelectorSummary({ selector }: NodeSelectorSummaryProps) {
  const labels = selector?.matchLabels;
  const exprs = selector?.matchExpressions;

  if (!labels && !exprs) {
    return (
      <Box sx={{ minWidth: '70px' }}>
        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          All Nodes
        </Typography>
      </Box>
    );
  }

  const displayText = getNodeSelectorSummaryText(selector);
  const tooltipText = JSON.stringify(selector || {}, null, 2);

  return (
    <Box sx={{ minWidth: '70px', maxWidth: '160px' }}>
      <Tooltip title={<pre style={{ margin: 0, fontSize: '0.75rem' }}>{tooltipText}</pre>}>
        <Typography
          tabIndex={0}
          variant="body2"
          sx={{
            cursor: 'help',
            textDecoration: 'underline dotted',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: 'block',
          }}
        >
          {displayText}
        </Typography>
      </Tooltip>
    </Box>
  );
}
