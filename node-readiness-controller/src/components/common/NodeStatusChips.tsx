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

import { StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box } from '@mui/material';
import React from 'react';

/**
 * Props for the NodeStatusChips component.
 */
export interface NodeStatusChipsProps {
  /** Total number of worker nodes targeted by the rule. */
  targeted: number;
  /** Number of nodes where all readiness conditions are satisfied (taint absent). */
  satisfied: number | 'N/A';
  /** Number of nodes failing one or more conditions (taint present). */
  unsatisfied: number | 'N/A';
  /** Number of nodes that experienced evaluation errors. */
  failed: number;
}

/**
 * Renders a row of semantic Headlamp StatusLabel chips displaying targeted,
 * satisfied (taint absent), unsatisfied (taint present), and failed node counts.
 *
 * @param props - Component props containing node evaluation counts.
 * @returns Rendered JSX chip row.
 */
export default function NodeStatusChips({
  targeted,
  satisfied,
  unsatisfied,
  failed,
}: NodeStatusChipsProps) {
  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      <StatusLabel status="" sx={{ fontSize: '0.8125rem', py: 0.25 }}>
        Targeted: {targeted}
      </StatusLabel>
      <StatusLabel status="success" sx={{ fontSize: '0.8125rem', py: 0.25 }}>
        Taint Absent: {satisfied}
      </StatusLabel>
      <StatusLabel
        status={Number(unsatisfied) > 0 ? 'warning' : ''}
        sx={{ fontSize: '0.8125rem', py: 0.25 }}
      >
        Taint Present: {unsatisfied}
      </StatusLabel>
      <StatusLabel status={failed > 0 ? 'error' : ''} sx={{ fontSize: '0.8125rem', py: 0.25 }}>
        Evaluation Errors: {failed}
      </StatusLabel>
    </Box>
  );
}
