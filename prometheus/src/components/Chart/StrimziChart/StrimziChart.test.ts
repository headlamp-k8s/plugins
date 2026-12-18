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

import { getKafkaChartConfigs } from './StrimziChart';

// GenericMetricsChart imports @kinvolk/headlamp-plugin/lib/k8s, which only resolves in the plugin
// build; the chart configs don't need it.
vi.mock('../GenericMetricsChart/GenericMetricsChart', () => ({ CustomToggleButton: () => null }));

/** Returns the metric-name regex of the query's `__name__=~"…"` matcher, anchored like PromQL's. */
function metricNamePattern(query: string): RegExp {
  const match = query.match(/__name__=~"([^"]+)"/);
  expect(match).not.toBeNull();
  return new RegExp(`^(?:${match![1]})$`);
}

describe('Strimzi Kafka chart configuration', () => {
  const configs = getKafkaChartConfigs('kafka');
  const plots = (key: string) => configs.find(config => config.key === key)!.plots;

  test.each([
    ['throughput', 0, 'bytesin'],
    ['throughput', 1, 'bytesout'],
    ['messages', 0, 'messagesin'],
  ])('%s plot %i matches the %s counter of both Strimzi metrics setups', (key, index, meter) => {
    const pattern = metricNamePattern(plots(key)[index].query);

    // JMX Prometheus Exporter with Strimzi's example kafka-metrics.yaml.
    expect(pattern.test(`kafka_server_brokertopicmetrics_${meter}_total`)).toBe(true);
    // Strimzi Metrics Reporter.
    expect(pattern.test(`kafka_server_brokertopicmetrics_${meter}persec_total`)).toBe(true);
    // Not exported by either setup.
    expect(pattern.test(`kafka_server_brokertopicmetrics_${meter}persec_count`)).toBe(false);
  });

  test('skips the all-topics series so traffic is not counted twice', () => {
    for (const plot of [...plots('throughput'), ...plots('messages')]) {
      expect(plot.query).toContain('topic!=""');
    }
  });
});
