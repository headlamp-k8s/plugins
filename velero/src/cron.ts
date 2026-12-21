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

import { CronExpressionParser } from 'cron-parser';

/**
 * Optional Velero prefix: `CRON_TZ=<IANA timezone> <cron fields>`, or its alias `TZ=`.
 * Velero parses schedules with robfig/cron, which accepts both.
 */
const CRON_TZ_PREFIX = /^(?:CRON_)?TZ=(\S+)\s+(.+)$/;

/** Velero `@every <duration>` (Go time.ParseDuration units). */
const EVERY_PREFIX = /^@every\s+(\S+)$/i;

/**
 * Descriptors Velero accepts that `cron-parser` rejects, mapped to an equivalent
 * it understands. Velero parses schedules with robfig-style `ParseStandard`,
 * where `@midnight` is an alias of `@daily`. Matched case-sensitively, because
 * Velero's parser compares descriptors exactly.
 */
const DESCRIPTOR_ALIASES = new Map<string, string>([['@midnight', '@daily']]);

/** Go-style duration token: number + unit (ns|us|µs|ms|s|m|h). */
const GO_DURATION_TOKEN = /([+-]?(?:\d+(?:\.\d*)?|\.\d+))(ns|us|µs|μs|ms|s|m|h)/gy;

const GO_DURATION_MS: Record<string, number> = {
  ns: 1e-6,
  us: 0.001,
  µs: 0.001,
  μs: 0.001,
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
};

/**
 * Splits an optional CRON_TZ= or TZ= prefix from a Velero schedule expression.
 * Returns the cron fields and timezone (UTC when no prefix is present).
 */
export function parseVeleroCron(cronSchedule: string): { cron: string; tz: string } {
  const expression = cronSchedule.trim();
  const match = expression.match(CRON_TZ_PREFIX);
  if (match) {
    return { tz: match[1], cron: match[2].trim() };
  }
  return { cron: expression, tz: 'UTC' };
}

/**
 * Parses a Go `time.ParseDuration` string (e.g. `5m`, `1h30m10s`) to milliseconds.
 * Returns undefined when the string is empty or not fully consumed.
 */
export function parseGoDurationMs(duration: string): number | undefined {
  const input = duration.trim();
  if (!input) {
    return undefined;
  }

  let totalMs = 0;
  let matched = false;
  GO_DURATION_TOKEN.lastIndex = 0;

  while (GO_DURATION_TOKEN.lastIndex < input.length) {
    const match = GO_DURATION_TOKEN.exec(input);
    if (!match) {
      return undefined;
    }
    matched = true;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount)) {
      return undefined;
    }
    totalMs += amount * GO_DURATION_MS[match[2]];
  }

  return matched ? totalMs : undefined;
}

/**
 * Normalize `@every` delay to robfig/cron (Velero) semantics:
 * sub-second delays round up to 1s; fractional seconds are truncated.
 */
function normalizeEveryIntervalMs(ms: number): number | undefined {
  if (!Number.isFinite(ms) || ms <= 0) {
    return undefined;
  }
  const truncatedToSecond = Math.floor(ms / 1000) * 1000;
  return Math.max(truncatedToSecond, 1000);
}

/**
 * Next run for `@every <duration>`.
 * Advances from `anchor` by the interval until after `now`, in O(1) arithmetic
 * (no per-interval loop — tiny delays with old anchors must not freeze the UI).
 * When no anchor is provided, the next run is `now + interval`.
 */
function getNextEveryRun(expression: string, now: Date, anchor?: Date): Date | undefined {
  const match = expression.match(EVERY_PREFIX);
  if (!match) {
    return undefined;
  }
  const parsed = parseGoDurationMs(match[1]);
  if (parsed === undefined) {
    return undefined;
  }
  const ms = normalizeEveryIntervalMs(parsed);
  if (ms === undefined) {
    return undefined;
  }

  const start = (anchor ?? now).getTime();
  const nowMs = now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(nowMs)) {
    return undefined;
  }

  const elapsed = nowMs - start;
  const periods = Math.floor(elapsed / ms) + 1;
  return new Date(start + periods * ms);
}

/** Parses an ISO timestamp; returns undefined when missing or invalid. */
export function parseScheduleAnchor(raw: string | undefined): Date | undefined {
  if (!raw) {
    return undefined;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * Returns the next run time for a Velero cron schedule, or undefined when invalid.
 * For `@every`, pass `everyAnchor` (status.lastBackup or creationTimestamp) so the
 * interval is measured from that point rather than from `from` alone.
 */
export function getNextScheduledRun(
  cronSchedule: string | undefined,
  from: Date = new Date(),
  everyAnchor?: Date
): Date | undefined {
  const expression = cronSchedule?.trim();
  if (!expression) {
    return undefined;
  }

  const { cron, tz } = parseVeleroCron(expression);

  if (EVERY_PREFIX.test(cron)) {
    return getNextEveryRun(cron, from, everyAnchor);
  }

  try {
    return CronExpressionParser.parse(DESCRIPTOR_ALIASES.get(cron) ?? cron, {
      currentDate: from,
      tz,
    })
      .next()
      .toDate();
  } catch {
    return undefined;
  }
}

/** Locale-formatted next run time for display in the coverage panel. */
export function formatNextScheduledRun(
  cronSchedule: string | undefined,
  from: Date = new Date(),
  everyAnchor?: Date
): string {
  const next = getNextScheduledRun(cronSchedule, from, everyAnchor);
  if (!next) {
    return 'N/A';
  }

  return next.toLocaleString();
}
