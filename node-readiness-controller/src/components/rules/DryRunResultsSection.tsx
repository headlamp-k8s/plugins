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

import { Box, Chip, Typography } from '@mui/material';
import React from 'react';
import type { DryRunResults } from '../../resources';

/**
 * Props for the DryRunResultsSection component.
 */
export interface DryRunResultsSectionProps {
  /** Simulation outcome data from the rule status. */
  results?: DryRunResults;
  /** Count of node evaluation errors observed during simulation. */
  failed?: number;
}

/**
 * Renders a simulation results summary box detailing affected nodes, predicted taint
 * additions and removals, risky operation counts, and evaluation errors in dry-run mode.
 *
 * @param props - Component props containing simulation results and error counts.
 * @returns Rendered JSX simulation summary box or fallback pending indicator.
 */
export default function DryRunResultsSection({ results, failed = 0 }: DryRunResultsSectionProps) {
  if (!results) {
    return <>Pending simulation</>;
  }

  return (
    <Box>
      {results.summary && (
        <Typography variant="body2" gutterBottom>
          {results.summary}
        </Typography>
      )}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
        <Chip
          label={`Affected Nodes: ${results.affectedNodes || 0}`}
          size="small"
          color="primary"
        />
        <Chip label={`Taints To Add: ${results.taintsToAdd || 0}`} size="small" color="warning" />
        <Chip
          label={`Taints To Remove: ${results.taintsToRemove || 0}`}
          size="small"
          color="success"
        />
        <Chip
          label={`Risky Operations: ${results.riskyOperations || 0}`}
          size="small"
          color="error"
        />
        {failed > 0 && <Chip label={`Evaluation Errors: ${failed}`} size="small" color="error" />}
      </Box>
    </Box>
  );
}
