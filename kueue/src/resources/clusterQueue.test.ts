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
  getClusterQueueInactiveCauses,
  getResourceGroupRows,
  getUniqueFlavorNames,
  normalizeAdmissionChecksStrategy,
  renderClusterQueueStatus,
  renderConditions,
  renderFlavorNominalQuota,
  renderLabelSelector,
  renderResourceGroups,
  renderResourceGroupsSummary,
  renderStringList,
} from './clusterQueueFormatters';

describe('ClusterQueue formatters', () => {
  it('summarizes resource groups and unique referenced flavors', () => {
    const resourceGroups = [
      {
        coveredResources: ['cpu', 'memory'],
        flavors: [
          { name: 'default', resources: [{ name: 'cpu', nominalQuota: '8' }] },
          { name: 'spot', resources: [{ name: 'cpu', nominalQuota: '16' }] },
        ],
      },
      {
        coveredResources: ['nvidia.com/gpu'],
        flavors: [{ name: 'default', resources: [{ name: 'nvidia.com/gpu', nominalQuota: '2' }] }],
      },
    ];

    expect(renderResourceGroupsSummary(resourceGroups)).toBe('2 groups, 3 flavors');
    expect(getUniqueFlavorNames(resourceGroups)).toEqual(['default', 'spot']);
  });

  it('renders the nominal quota one flavor gives across resource groups', () => {
    const resourceGroups = [
      {
        coveredResources: ['cpu', 'memory'],
        flavors: [
          {
            name: 'default',
            resources: [
              { name: 'cpu', nominalQuota: '8' },
              { name: 'memory', nominalQuota: '16Gi' },
            ],
          },
          { name: 'spot', resources: [{ name: 'cpu', nominalQuota: '16' }] },
        ],
      },
      {
        coveredResources: ['nvidia.com/gpu'],
        flavors: [{ name: 'default', resources: [{ name: 'nvidia.com/gpu', nominalQuota: 2 }] }],
      },
      { coveredResources: ['pods'], flavors: [{ name: 'empty' }] },
    ];

    expect(renderFlavorNominalQuota(resourceGroups, 'default')).toBe(
      'cpu: 8, memory: 16Gi, nvidia.com/gpu: 2'
    );
    expect(renderFlavorNominalQuota(resourceGroups, 'spot')).toBe('cpu: 16');
    expect(renderFlavorNominalQuota(resourceGroups, 'empty')).toBe('-');
    expect(renderFlavorNominalQuota(resourceGroups, 'missing')).toBe('-');
  });

  it('flattens resource groups for detail tables', () => {
    expect(
      getResourceGroupRows([
        {
          coveredResources: ['cpu', 'memory'],
          flavors: [
            {
              name: 'default',
              resources: [
                {
                  name: 'cpu',
                  nominalQuota: '8',
                  borrowingLimit: '4',
                  lendingLimit: '2',
                },
              ],
            },
          ],
        },
        {
          coveredResources: ['nvidia.com/gpu'],
          flavors: [{ name: 'gpu' }],
        },
      ])
    ).toEqual([
      {
        group: 'Group 1',
        coveredResources: 'cpu, memory',
        flavor: 'default',
        resource: 'cpu',
        nominalQuota: '8',
        borrowingLimit: '4',
        lendingLimit: '2',
      },
      {
        group: 'Group 2',
        coveredResources: 'nvidia.com/gpu',
        flavor: 'gpu',
        resource: '-',
        nominalQuota: '-',
      },
    ]);
  });

  it('safely handles undefined and null array parameters without throwing errors', () => {
    expect(renderResourceGroupsSummary(undefined)).toBe('-');
    expect(renderResourceGroupsSummary(null)).toBe('-');
    expect(getUniqueFlavorNames(undefined)).toEqual([]);
    expect(getUniqueFlavorNames(null)).toEqual([]);
    expect(getResourceGroupRows(undefined)).toEqual([]);
    expect(getResourceGroupRows(null)).toEqual([]);
    expect(renderConditions(undefined)).toBe('-');
    expect(renderConditions(null)).toBe('-');
    expect(renderResourceGroups(undefined)).toBe('-');
    expect(renderResourceGroups(null)).toBe('-');
    expect(renderStringList(undefined)).toBe('-');
    expect(renderStringList(null)).toBe('-');
  });

  it('derives a readable status from the Active condition', () => {
    expect(renderClusterQueueStatus({ type: 'Active', status: 'True', reason: 'Ready' })).toBe(
      'Active'
    );
    expect(
      renderClusterQueueStatus({ type: 'Active', status: 'False', reason: 'FlavorNotFound' })
    ).toBe('Inactive');
    expect(renderClusterQueueStatus()).toBe('Unknown');
  });

  it('formats namespace selectors', () => {
    expect(renderLabelSelector()).toBe('All namespaces');
    expect(renderLabelSelector({})).toBe('All namespaces');
    expect(renderLabelSelector({ matchLabels: { team: 'platform' } })).toBe('team=platform');
    expect(
      renderLabelSelector({
        matchExpressions: [{ key: 'environment', operator: 'In', values: ['dev', 'prod'] }],
      })
    ).toBe('environment In (dev, prod)');
  });

  it('explains an inactive ClusterQueue from its spec and the existing resources', () => {
    const groups = [
      { flavors: [{ name: 'default' }, { name: 'missing-flavor' }] },
      { flavors: [{ name: 'default' }] },
    ];
    const strategy = {
      admissionChecks: [{ name: 'prov' }, { name: 'missing-check' }, { name: 'down' }],
    };
    const condition = {
      type: 'Active',
      status: 'False' as const,
      reason: 'Stopped',
      message:
        "Can't admit new workloads: is stopped, references missing ResourceFlavor(s): missing-flavor.",
    };

    expect(
      getClusterQueueInactiveCauses(
        condition,
        groups,
        strategy,
        ['default'],
        [
          { name: 'prov', active: true },
          { name: 'down', active: false },
        ]
      )
    ).toEqual({
      reason: 'Stopped',
      explanation:
        'The ClusterQueue has a stopPolicy set, so Kueue does not admit new Workloads from it. With HoldAndDrain, admitted Workloads are evicted too.',
      message: condition.message,
      missingFlavors: ['missing-flavor'],
      missingAdmissionChecks: ['missing-check'],
      inactiveAdmissionChecks: ['down'],
    });

    // Lists that are not loaded (or not readable) report nothing missing.
    expect(
      getClusterQueueInactiveCauses({ ...condition, reason: 'Novel' }, groups, strategy)
    ).toMatchObject({ explanation: undefined, missingFlavors: [], missingAdmissionChecks: [] });
    expect(
      getClusterQueueInactiveCauses({ ...condition, reason: 'constructor' }, groups, strategy)
        ?.explanation
    ).toBeUndefined();

    expect(
      getClusterQueueInactiveCauses({ type: 'Active', status: 'True' }, groups, strategy)
    ).toBeNull();
    expect(getClusterQueueInactiveCauses(undefined, groups, strategy)).toBeNull();
  });

  it('reads the v1beta1 admissionChecks list as checks on all flavors', () => {
    const legacy = normalizeAdmissionChecksStrategy(undefined, ['prov', 'missing-check']);
    expect(legacy).toEqual({ admissionChecks: [{ name: 'prov' }, { name: 'missing-check' }] });

    expect(
      normalizeAdmissionChecksStrategy({ admissionChecks: [{ name: 'a', onFlavors: ['gpu'] }] }, [
        'b',
      ])
    ).toEqual({ admissionChecks: [{ name: 'a', onFlavors: ['gpu'] }, { name: 'b' }] });
    expect(normalizeAdmissionChecksStrategy()).toEqual({ admissionChecks: [] });

    expect(
      getClusterQueueInactiveCauses(
        { type: 'Active', status: 'False', reason: 'AdmissionCheckNotFound' },
        [{ flavors: [{ name: 'default' }] }],
        legacy,
        ['default'],
        [{ name: 'prov', active: false }]
      )
    ).toMatchObject({
      missingAdmissionChecks: ['missing-check'],
      inactiveAdmissionChecks: ['prov'],
    });
  });
});
