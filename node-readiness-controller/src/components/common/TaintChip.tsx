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
import type { NodeReadinessTaint } from '../../resources';

/**
 * Props for the TaintChip component.
 */
export interface TaintChipProps {
  /** The taint specification managed by the readiness rule. */
  taint?: NodeReadinessTaint;
}

/**
 * Formats a NodeReadinessTaint object into a canonical Kubernetes taint string ('key=value:effect' or 'key:effect').
 *
 * @param taint - The taint object to format.
 * @returns Formatted taint string, or 'None' if undefined.
 */
export function formatTaint(taint?: NodeReadinessTaint): string {
  if (!taint) return 'None';
  return taint.value
    ? `${taint.key}=${taint.value}:${taint.effect}`
    : `${taint.key}:${taint.effect}`;
}

/**
 * Renders a compact taint key chip with a hover tooltip displaying the complete taint definition.
 *
 * @param props - Component props containing the taint specification.
 * @returns Rendered JSX element with tooltip.
 */
export default function TaintChip({ taint }: TaintChipProps) {
  if (!taint) {
    return (
      <Typography variant="body2" color="text.secondary">
        None
      </Typography>
    );
  }

  const fullText = formatTaint(taint);

  return (
    <Box sx={{ minWidth: '100px' }}>
      <Tooltip title={fullText}>
        <Typography
          tabIndex={0}
          variant="body2"
          sx={{
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: '120px',
          }}
        >
          {taint.key}
        </Typography>
      </Tooltip>
    </Box>
  );
}
