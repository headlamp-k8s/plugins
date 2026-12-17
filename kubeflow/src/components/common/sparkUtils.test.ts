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

import {
  aggregateSparkResources,
  getScheduledSparkApplicationStatus,
  getSparkApplicationStatus,
  getSparkApplicationType,
} from './sparkUtils';

describe('Spark Utilities', () => {
  describe('getSparkApplicationStatus', () => {
    it('should return Pending for null/undefined', () => {
      expect(getSparkApplicationStatus(null).label).toBe('Pending');
      expect(getSparkApplicationStatus(undefined).label).toBe('Pending');
    });

    it('should return Running for RUNNING state', () => {
      const app = { status: { applicationState: { state: 'RUNNING' } } } as any;
      const status = getSparkApplicationStatus(app);
      expect(status.label).toBe('Running');
      expect(status.status).toBe('success');
    });

    it('should return Failed for FAILED state', () => {
      const app = { status: { applicationState: { state: 'FAILED' } } } as any;
      const status = getSparkApplicationStatus(app);
      expect(status.label).toBe('Failed');
      expect(status.status).toBe('error');
    });

    it('should handle underscores in states', () => {
      const app = { status: { applicationState: { state: 'SUBMISSION_FAILED' } } } as any;
      const status = getSparkApplicationStatus(app);
      expect(status.label).toBe('Submission Failed');
      expect(status.status).toBe('error');
    });
  });

  describe('getScheduledSparkApplicationStatus', () => {
    it('should return Suspended when suspended', () => {
      const app = { spec: { suspend: true } } as any;
      const status = getScheduledSparkApplicationStatus(app);
      expect(status.label).toBe('Suspended');
      expect(status.status).toBe('warning');
    });

    it('should return Scheduled for normal state', () => {
      const app = { spec: { suspend: false }, status: { scheduleState: 'Scheduled' } } as any;
      const status = getScheduledSparkApplicationStatus(app);
      expect(status.label).toBe('Scheduled');
    });
  });

  describe('getSparkApplicationType', () => {
    it('should return Python for python', () => {
      const type = getSparkApplicationType('Python');
      expect(type.label).toBe('Python');
      expect(type.icon).toBe('mdi:language-python');
    });

    it('should return Scala for scala', () => {
      const type = getSparkApplicationType('Scala');
      expect(type.label).toBe('Scala');
    });
  });

  describe('aggregateSparkResources', () => {
    it('should aggregate resources correctly', () => {
      const apps = [
        {
          spec: {
            driver: { cores: 1, memory: '1Gi' },
            executor: { cores: 2, memory: '2Gi', instances: 2 },
          },
        },
      ] as any[];
      const totals = aggregateSparkResources(apps);
      expect(totals.cpu).toBe(5); // 1 + 2*2
      expect(totals.memory).toBe(5); // 1 + 2*2
    });

    it('reads memory in the JVM format Spark takes, as in the operator examples', () => {
      const apps = [
        // spark-operator's examples/spark-pi.yaml
        { spec: { driver: { memory: '512m' }, executor: { memory: '512m', instances: 2 } } },
        // A number without a unit is MiB for spark.driver.memory and spark.executor.memory
        { spec: { driver: { memory: '1g' }, executor: { memory: '2048', instances: 1 } } },
        { spec: { driver: { memory: '1024mb' }, executor: { memory: '1048576k', instances: 1 } } },
      ] as any[];
      // 0.5 + 0.5*2, then 1 + 2, then 1 + 1 GiB
      expect(aggregateSparkResources(apps).memory).toBe(6.5);
    });
  });
});
