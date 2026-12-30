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

import { volcanoRouteNames } from '../../utils/volcanoRoutes';
import {
  formatLabelMatch,
  getHyperNodeMemberDisplay,
  getHyperNodeMemberLink,
  NODE_ROUTE_NAME,
} from './members';

describe('getHyperNodeMemberDisplay', () => {
  it('shows the name of an exactMatch Node member and links to the Node page', () => {
    expect(
      getHyperNodeMemberDisplay({ type: 'Node', selector: { exactMatch: { name: 'worker-1' } } })
    ).toEqual({
      type: 'Node',
      selectorKind: 'Exact Match',
      value: 'worker-1',
      link: { routeName: NODE_ROUTE_NAME, params: { name: 'worker-1' } },
    });
  });

  it('shows the name of an exactMatch HyperNode member and links to its details page', () => {
    expect(
      getHyperNodeMemberDisplay({ type: 'HyperNode', selector: { exactMatch: { name: 'rack-a' } } })
    ).toEqual({
      type: 'HyperNode',
      selectorKind: 'Exact Match',
      value: 'rack-a',
      link: { routeName: volcanoRouteNames.hyperNodeDetail, params: { name: 'rack-a' } },
    });
  });

  it('shows the pattern of a regexMatch member without a link', () => {
    expect(
      getHyperNodeMemberDisplay({ type: 'Node', selector: { regexMatch: { pattern: '^gpu-.*' } } })
    ).toEqual({ type: 'Node', selectorKind: 'Regex Match', value: '^gpu-.*' });
  });

  it('shows the selector of a labelMatch member without a link', () => {
    expect(
      getHyperNodeMemberDisplay({
        type: 'Node',
        selector: {
          labelMatch: {
            matchLabels: { 'topology/rack': 'a' },
            matchExpressions: [{ key: 'zone', operator: 'In', values: ['z1', 'z2'] }],
          },
        },
      })
    ).toEqual({
      type: 'Node',
      selectorKind: 'Label Match',
      value: 'topology/rack=a, zone in (z1,z2)',
    });
  });

  it('falls back to dashes when the member has no type or selector', () => {
    expect(getHyperNodeMemberDisplay({})).toEqual({ type: '-', selectorKind: '-', value: '-' });
  });
});

describe('formatLabelMatch', () => {
  it('formats matchLabels as key=value pairs', () => {
    expect(formatLabelMatch({ matchLabels: { a: '1', b: '2' } })).toBe('a=1, b=2');
  });

  it('formats every matchExpressions operator the way kubectl does', () => {
    expect(
      formatLabelMatch({
        matchExpressions: [
          { key: 'zone', operator: 'In', values: ['a', 'b'] },
          { key: 'tier', operator: 'NotIn', values: ['spot'] },
          { key: 'gpu', operator: 'Exists' },
          { key: 'taint', operator: 'DoesNotExist' },
        ],
      })
    ).toBe('zone in (a,b), tier notin (spot), gpu, !taint');
  });

  it('returns a dash for an empty selector', () => {
    expect(formatLabelMatch({})).toBe('-');
  });
});

describe('getHyperNodeMemberLink', () => {
  it('links exactMatch members by type', () => {
    expect(
      getHyperNodeMemberLink({ type: 'Node', selector: { exactMatch: { name: 'n1' } } })
    ).toEqual({ routeName: NODE_ROUTE_NAME, params: { name: 'n1' } });
    expect(
      getHyperNodeMemberLink({ type: 'HyperNode', selector: { exactMatch: { name: 'h1' } } })
    ).toEqual({ routeName: volcanoRouteNames.hyperNodeDetail, params: { name: 'h1' } });
  });

  it('has no link for regexMatch or labelMatch members', () => {
    expect(
      getHyperNodeMemberLink({
        type: 'HyperNode',
        selector: { regexMatch: { pattern: 'rack-.*' } },
      })
    ).toBeUndefined();
    expect(
      getHyperNodeMemberLink({
        type: 'Node',
        selector: { labelMatch: { matchLabels: { a: 'b' } } },
      })
    ).toBeUndefined();
  });

  it('has no link for an exactMatch member without a type', () => {
    expect(getHyperNodeMemberLink({ selector: { exactMatch: { name: 'n1' } } })).toBeUndefined();
  });
});
