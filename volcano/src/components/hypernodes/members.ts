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

import type {
  HyperNodeLabelSelectorRequirement,
  HyperNodeMember,
  HyperNodeMemberSelector,
} from '../../resources/hypernode';
import { volcanoRouteNames } from '../../utils/volcanoRoutes';

/** Headlamp's built-in route name for the Node details page. */
export const NODE_ROUTE_NAME = 'node';

/** Selector kind shown in the Members table. */
export type HyperNodeSelectorKind = 'Exact Match' | 'Regex Match' | 'Label Match' | '-';

/** Route a member links to. */
export interface HyperNodeMemberLink {
  routeName: string;
  params: { name: string };
}

/** Display values for one row of the Members table. */
export interface HyperNodeMemberDisplay {
  type: string;
  selectorKind: HyperNodeSelectorKind;
  value: string;
  link?: HyperNodeMemberLink;
}

/**
 * Formats one label selector requirement the way kubectl prints selectors.
 *
 * @param requirement Label selector requirement.
 * @returns Text such as `zone in (a,b)`, `gpu` or `!spot`.
 */
function formatLabelRequirement({ key, operator, values = [] }: HyperNodeLabelSelectorRequirement) {
  switch (operator) {
    case 'In':
      return `${key} in (${values.join(',')})`;
    case 'NotIn':
      return `${key} notin (${values.join(',')})`;
    case 'Exists':
      return key;
    case 'DoesNotExist':
      return `!${key}`;
    default:
      return `${key} ${operator} (${values.join(',')})`;
  }
}

/**
 * Formats a `labelMatch` selector as one line of text.
 *
 * @param labelMatch Label selector of a member.
 * @returns Text such as `topology/rack=a, zone in (a,b)`, or `-` when it is empty.
 */
export function formatLabelMatch(labelMatch: NonNullable<HyperNodeMemberSelector['labelMatch']>) {
  const parts = [
    ...Object.entries(labelMatch.matchLabels ?? {}).map(([key, value]) => `${key}=${value}`),
    ...(labelMatch.matchExpressions ?? []).map(formatLabelRequirement),
  ];

  return parts.length ? parts.join(', ') : '-';
}

/**
 * Returns the page an exact-match member links to: the Node page for Node members and
 * the HyperNode details page for HyperNode members. Regex and label members select
 * several objects, so they have no link.
 *
 * @param member HyperNode member.
 * @returns Link target, or `undefined` when the member has none.
 */
export function getHyperNodeMemberLink(member: HyperNodeMember): HyperNodeMemberLink | undefined {
  const name = member.selector?.exactMatch?.name;
  if (!name) {
    return undefined;
  }

  if (member.type === 'Node') {
    return { routeName: NODE_ROUTE_NAME, params: { name } };
  }

  if (member.type === 'HyperNode') {
    return { routeName: volcanoRouteNames.hyperNodeDetail, params: { name } };
  }

  return undefined;
}

/**
 * Turns a HyperNode member into the values shown in the Members table.
 *
 * @param member HyperNode member.
 * @returns Type, selector kind, selector text and optional link target.
 */
export function getHyperNodeMemberDisplay(member: HyperNodeMember): HyperNodeMemberDisplay {
  const type = member.type || '-';
  const selector = member.selector ?? {};
  const link = getHyperNodeMemberLink(member);

  if (selector.exactMatch) {
    return { type, selectorKind: 'Exact Match', value: selector.exactMatch.name || '-', link };
  }

  if (selector.regexMatch) {
    return { type, selectorKind: 'Regex Match', value: selector.regexMatch.pattern || '-' };
  }

  if (selector.labelMatch) {
    return { type, selectorKind: 'Label Match', value: formatLabelMatch(selector.labelMatch) };
  }

  return { type, selectorKind: '-', value: '-' };
}
