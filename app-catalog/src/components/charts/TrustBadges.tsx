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

import { Icon } from '@iconify/react';
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Box, Tooltip, Typography } from '@mui/material';

/**
 * ArtifactHub trust fields read from a chart search result or chart detail response.
 * Any field may be absent in older or non-ArtifactHub responses.
 */
export interface TrustMetadata {
  /** Package-level CNCF project flag. */
  cncf?: boolean;
  /** Package-level official chart flag. */
  official?: boolean;
  /** Repository-level trust flags. */
  repository?: {
    /** Repository-level CNCF project flag. */
    cncf?: boolean;
    /** Repository-level official flag. */
    official?: boolean;
    /** Whether ArtifactHub verified the repository publisher. */
    verified_publisher?: boolean;
  };
}

/**
 * Resolved trust state for each badge: `true` when marked, `false` when explicitly
 * unmarked, and `undefined` when the metadata is missing.
 */
type TrustStatus = {
  cncf: boolean | undefined;
  official: boolean | undefined;
  verified: boolean | undefined;
};

type TrustKind = keyof TrustStatus;

interface TrustDescriptor {
  label: string;
  icon: string;
  fontSize: string;
  unmarked: string;
  unavailable: string;
}

const badgeOrder: TrustKind[] = ['cncf', 'official', 'verified'];
const detailOrder: TrustKind[] = ['verified', 'official', 'cncf'];
const trustDescriptors: Record<TrustKind, TrustDescriptor> = {
  cncf: {
    label: 'CNCF Project',
    icon: 'simple-icons:cncf',
    fontSize: '20px',
    unmarked: 'Chart is not marked as a CNCF project.',
    unavailable: 'CNCF project metadata is not available.',
  },
  official: {
    label: 'Official Chart',
    icon: 'mdi:star-circle',
    fontSize: '22px',
    unmarked: 'Chart is not marked as official.',
    unavailable: 'Official chart metadata is not available.',
  },
  verified: {
    label: 'Verified Publisher',
    icon: 'mdi:check-decagram',
    fontSize: '22px',
    unmarked: 'Publisher is not marked as verified.',
    unavailable: 'Publisher verification metadata is not available.',
  },
};

/**
 * Combines package- and repository-level flags: any `true` wins, then any `false`,
 * otherwise the state is unknown.
 */
function resolveFlag(...values: Array<boolean | undefined>) {
  if (values.includes(true)) {
    return true;
  }
  if (values.includes(false)) {
    return false;
  }
  return undefined;
}

/**
 * Resolves the CNCF, official, and verified publisher state of a chart.
 *
 * @param chart - The chart metadata, or nothing while it is loading.
 * @returns The resolved state of each trust badge.
 */
export function getTrustStatus(chart?: TrustMetadata | null): TrustStatus {
  return {
    cncf: resolveFlag(chart?.cncf, chart?.repository?.cncf),
    official: resolveFlag(chart?.official, chart?.repository?.official),
    verified: resolveFlag(chart?.repository?.verified_publisher),
  };
}

function getTrustMessages(
  status: TrustStatus,
  t: (key: string) => string,
  includePositive: boolean
): string[] {
  const hasAnyMetadata = badgeOrder.some(kind => status[kind] !== undefined);
  if (!hasAnyMetadata) {
    return [t('Trust metadata is not available for this chart.')];
  }

  return detailOrder.flatMap(kind => {
    const descriptor = trustDescriptors[kind];
    const state = status[kind];
    let message: string | undefined;
    if (state === true) {
      message = includePositive ? descriptor.label : undefined;
    } else {
      message = state === false ? descriptor.unmarked : descriptor.unavailable;
    }
    return message ? [t(message)] : [];
  });
}

/**
 * Creates the screen-reader announcement for the chart's resolved trust state.
 *
 * @param chart - The loaded chart metadata.
 * @param t - Translation function for localized badge and status labels.
 * @returns A concise announcement combining the chart's trust details.
 */
export function getTrustAnnouncement(chart: TrustMetadata, t: (key: string) => string): string {
  return getTrustMessages(getTrustStatus(chart), t, true).join(' ');
}

interface TrustBadgesProps {
  /** The chart whose trust metadata is shown. */
  chart?: TrustMetadata | null;
  /** Details mode explains neutral states and makes badges keyboard-focusable. */
  variant?: 'card' | 'details';
}

/**
 * Shows the CNCF project, official chart, and verified publisher badges for a chart.
 * Unmarked and missing metadata are described neutrally, not as a safety claim.
 */
export function TrustBadges({ chart, variant = 'card' }: TrustBadgesProps) {
  const { t } = useTranslation();
  const status = getTrustStatus(chart);
  const isDetails = variant === 'details';
  const visibleBadges = badgeOrder
    .map(kind => ({ ...trustDescriptors[kind], state: status[kind] }))
    .filter(badge => badge.state === true);
  const messages = isDetails ? getTrustMessages(status, t, false) : [];

  if (!isDetails && visibleBadges.length === 0) {
    return null;
  }

  return (
    <Box
      role="group"
      display="flex"
      flexDirection={isDetails ? 'column' : 'row'}
      alignItems={isDetails ? 'flex-start' : 'center'}
      gap={isDetails ? 0.5 : 0}
      flexWrap="wrap"
      minWidth={0}
      aria-label={t('Chart trust information')}
    >
      <Box display="flex" alignItems="center" flexWrap="wrap">
        {visibleBadges.map(badge => (
          <Tooltip key={badge.icon} title={t(badge.label)}>
            <Box
              component="span"
              role="img"
              aria-label={t(badge.label)}
              tabIndex={isDetails ? 0 : undefined}
              display="inline-flex"
              ml="0.5em"
              sx={{
                borderRadius: 0.5,
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: 2,
                },
              }}
            >
              <Box component="span" aria-hidden="true" display="inline-flex">
                <Icon
                  icon={badge.icon}
                  style={{
                    fontSize: badge.fontSize,
                  }}
                />
              </Box>
            </Box>
          </Tooltip>
        ))}
      </Box>
      {messages.map(message => (
        <Typography key={message} variant="body2" color="text.secondary">
          {message}
        </Typography>
      ))}
    </Box>
  );
}
