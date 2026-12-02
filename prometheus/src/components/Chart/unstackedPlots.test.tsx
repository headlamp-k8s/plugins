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

import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { CapiClusterCacheChart } from './CapiChart/CapiClusterCacheChart';
import { CapiQueueChart } from './CapiChart/CapiQueueChart';
import { CapiReconcileDurationChart } from './CapiChart/CapiReconcileDurationChart';
import { CapiWebhookChart } from './CapiChart/CapiWebhookChart';
import { CapiWorkersChart } from './CapiChart/CapiWorkersChart';
import type { ChartProps } from './Chart/Chart';
import { DiskChart } from './DiskChart/DiskChart';
import { KarpenterNodePoolResourceChart } from './KarpenterNodePoolResourceChart/KarpenterNodePoolResourceChart';

const charts = vi.hoisted(() => [] as ChartProps[]);

vi.mock('./Chart/Chart', () => ({
  default: (props: ChartProps) => {
    charts.push(props);
    return null;
  },
}));
// CapiChart imports @kinvolk/headlamp-plugin/lib/k8s, which only Headlamp provides; the charts
// only need this helper.
vi.mock('./CapiChart/CapiChart', () => ({ getChartXAxisProps: () => ({}) }));
// Loading the plugin's translations ends after the test environment is torn down, which
// Vitest reports as an unhandled error.
vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => ({
  ...(await importOriginal<typeof import('@kinvolk/headlamp-plugin/lib')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

const settings = {
  refresh: false,
  prometheusPrefix: 'monitoring/prometheus:9090',
  resolution: 'medium',
  subPath: '',
  timespan: '1h',
};
const capi = { ...settings, CapiTooltip: () => null };

/**
 * Renders a chart and returns its plots' stack IDs by query.
 *
 * @param chart - The chart to render.
 * @returns The `stackId` of each plot the chart draws.
 */
function stackIds(chart: ReactElement) {
  charts.length = 0;
  render(chart);
  return Object.fromEntries(
    charts.flatMap(({ plots }) => plots.map(({ query, stackId }) => [query, stackId]))
  );
}

// These charts plot values that don't add up, such as a usage and its limit, so stacking them
// would draw each line at the sum of the ones before it.
describe('charts of values that are not additive', () => {
  it.each([
    [
      'PVC disk usage',
      <DiskChart
        usageQuery="usage"
        capacityQuery="capacity"
        interval="1h"
        resolution="medium"
        prometheusPrefix="monitoring/prometheus:9090"
        autoRefresh={false}
        subPath=""
      />,
      ['usage', 'capacity'],
    ],
    [
      'Karpenter NodePool resources',
      <KarpenterNodePoolResourceChart
        {...settings}
        usageQuery="usage"
        limitQuery="limit"
        NodePoolTooltip={() => null}
      />,
      ['usage', 'limit'],
    ],
    [
      'Cluster API workers',
      <CapiWorkersChart {...capi} activeWorkersQuery="active" maxWorkersQuery="max" />,
      ['active', 'max'],
    ],
    [
      'Cluster API reconcile duration',
      <CapiReconcileDurationChart {...capi} p50Query="p50" p99Query="p99" />,
      ['p50', 'p99'],
    ],
    [
      'Cluster API webhook latency',
      <CapiWebhookChart
        {...capi}
        successRateQuery="success"
        errorRateQuery="error"
        p50DurationQuery="p50"
        p99DurationQuery="p99"
      />,
      ['p50', 'p99'],
    ],
    [
      'Cluster API queue',
      <CapiQueueChart
        {...capi}
        depthQuery="depth"
        addsRateQuery="adds"
        retriesRateQuery="retries"
      />,
      ['depth', 'adds', 'retries'],
    ],
    [
      'Cluster API cluster cache',
      <CapiClusterCacheChart
        {...capi}
        connectionUpQuery="up"
        healthcheckQuery="healthcheck"
        healthcheckSuccessRateQuery="success"
        healthcheckFailureRateQuery="failure"
        clientCacheWaitQuery="wait"
      />,
      ['up', 'healthcheck', 'success', 'failure', 'wait'],
    ],
  ])('draws each %s plot at its own value', (_, chart, queries) => {
    const ids = stackIds(chart);

    for (const query of queries) {
      expect(ids).toHaveProperty([query], null);
    }
  });

  it('keeps stacking the Cluster API webhook rates, which add up to the total', () => {
    const ids = stackIds(
      <CapiWebhookChart
        {...capi}
        successRateQuery="success"
        errorRateQuery="error"
        p50DurationQuery="p50"
        p99DurationQuery="p99"
      />
    );

    expect(ids).toHaveProperty('success', undefined);
    expect(ids).toHaveProperty('error', undefined);
  });

  it('starts the PVC disk axis at 0, as it did while the plots were stacked', () => {
    stackIds(
      <DiskChart
        usageQuery="usage"
        capacityQuery="capacity"
        interval="1h"
        resolution="medium"
        prometheusPrefix="monitoring/prometheus:9090"
        autoRefresh={false}
        subPath=""
      />
    );

    expect(charts[0].yAxisProps?.domain).toEqual([0, 'auto']);
    // Drawn last, usage stays on top of the larger capacity area.
    expect(charts[0].plots.map(({ query }) => query)).toEqual(['capacity', 'usage']);
  });
});
