import { Box, Chip, Tooltip } from '@mui/material';
import React from 'react';

export interface ActiveTaintChipsProps {
  /** Deduplicated list of active taint strings (e.g. 'key:NoSchedule'). */
  taints: string[];
  /** Maximum number of individual taint chips to display before collapsing into '+N more'. */
  maxVisible?: number;
  /** MUI Chip visual variant. */
  chipVariant?: 'filled' | 'outlined';
  /** Font weight applied to visible chips and overflow badge. */
  fontWeight?: number;
  /** Element or text rendered when no taints are active. */
  emptyFallback?: React.ReactNode;
  /** Optional ARIA label on the chip container group. */
  ariaLabel?: string;
}

/**
 * Renders active NRC taint chips with a bounded visible cap and an accessible overflow tooltip
 * so nodes gated by dozens of rules remain compact across tables, detail headers, and extensions.
 */
export default function ActiveTaintChips({
  taints,
  maxVisible = 5,
  chipVariant = 'outlined',
  fontWeight = 500,
  emptyFallback = 'None',
  ariaLabel,
}: ActiveTaintChipsProps) {
  if (taints.length === 0) {
    return <>{emptyFallback}</>;
  }

  const visibleTaints = taints.slice(0, maxVisible);
  const hiddenCount = taints.length - visibleTaints.length;
  const hiddenTaintsList = taints.slice(maxVisible).join(', ');

  return (
    <Box
      sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}
      role={ariaLabel ? 'group' : undefined}
      aria-label={ariaLabel}
    >
      {visibleTaints.map(taint => (
        <Chip
          key={taint}
          label={taint}
          size="small"
          color="warning"
          variant={chipVariant}
          aria-label={`Active taint: ${taint}`}
          sx={{ fontWeight }}
        />
      ))}
      {hiddenCount > 0 && (
        <Tooltip title={hiddenTaintsList}>
          <Chip
            label={`+${hiddenCount} more`}
            size="small"
            variant="outlined"
            tabIndex={0}
            aria-label={`${hiddenCount} additional active taint${
              hiddenCount > 1 ? 's' : ''
            }: ${hiddenTaintsList}`}
            sx={{ fontWeight }}
          />
        </Tooltip>
      )}
    </Box>
  );
}
