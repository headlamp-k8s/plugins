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
  bootstrapClusterRef,
  bridgeAuthType,
  bridgeHttpPort,
  bridgePodSelector,
  bridgeReplicasText,
  configRows,
  corsSummary,
  replicasPatch,
  withDefaultReplicas,
} from './bridge';

describe('bridgeHttpPort', () => {
  it('uses 8080 when no port is set', () => {
    expect(bridgeHttpPort(undefined)).toBe(8080);
    expect(bridgeHttpPort({})).toBe(8080);
  });

  it('uses the configured port', () => {
    expect(bridgeHttpPort({ port: 9090 })).toBe(9090);
  });
});

describe('bridgeReplicasText', () => {
  it('shows current over desired pods', () => {
    expect(bridgeReplicasText(3, 2)).toBe('2/3');
  });

  it('defaults to one desired pod and zero current pods', () => {
    expect(bridgeReplicasText(undefined, undefined)).toBe('0/1');
  });

  it('keeps a bridge scaled to zero', () => {
    expect(bridgeReplicasText(0, 0)).toBe('0/0');
  });
});

describe('bridgeAuthType', () => {
  it('returns none without authentication', () => {
    expect(bridgeAuthType(undefined)).toBe('none');
  });

  it('returns the configured type', () => {
    expect(bridgeAuthType({ type: 'scram-sha-512' })).toBe('scram-sha-512');
  });
});

describe('corsSummary', () => {
  it('returns a dash when CORS is not set', () => {
    expect(corsSummary(undefined)).toBe('-');
    expect(corsSummary({ allowedOrigins: [] })).toBe('-');
  });

  it('lists origins and methods', () => {
    expect(
      corsSummary({
        allowedOrigins: ['https://a.example', 'https://b.example'],
        allowedMethods: ['GET', 'POST'],
      })
    ).toBe('https://a.example, https://b.example (GET, POST)');
  });

  it('lists origins alone when no methods are set', () => {
    expect(corsSummary({ allowedOrigins: ['*'] })).toBe('*');
  });
});

describe('bridgePodSelector', () => {
  it('selects the bridge pods by cluster name and kind', () => {
    expect(bridgePodSelector('my-bridge')).toBe(
      'strimzi.io/cluster=my-bridge,strimzi.io/kind=KafkaBridge'
    );
  });
});

describe('configRows', () => {
  it('returns no rows when config is missing', () => {
    expect(configRows(undefined)).toEqual([]);
  });

  it('sorts keys and turns values into strings', () => {
    expect(configRows({ 'linger.ms': 5, acks: 'all', 'enable.idempotence': true })).toEqual([
      { name: 'acks', value: 'all' },
      { name: 'enable.idempotence', value: 'true' },
      { name: 'linger.ms', value: '5' },
    ]);
  });
});

describe('withDefaultReplicas', () => {
  it('fills in one replica when the spec leaves it unset', () => {
    const spec: { bootstrapServers: string; replicas?: number } = { bootstrapServers: 'b:9092' };
    expect(withDefaultReplicas(spec)).toEqual({
      bootstrapServers: 'b:9092',
      replicas: 1,
    });
  });

  it('keeps a replica count the spec sets, including zero', () => {
    expect(withDefaultReplicas({ replicas: 3 }).replicas).toBe(3);
    expect(withDefaultReplicas({ replicas: 0 }).replicas).toBe(0);
  });
});

describe('replicasPatch', () => {
  it('patches only spec.replicas', () => {
    expect(replicasPatch(2)).toEqual({ spec: { replicas: 2 } });
  });
});

describe('bootstrapClusterRef', () => {
  it('reads the cluster from a short service name in the bridge namespace', () => {
    expect(bootstrapClusterRef('my-cluster-kafka-bootstrap:9092', 'kafka')).toEqual({
      name: 'my-cluster',
      namespace: 'kafka',
    });
  });

  it('reads the namespace from a service DNS name', () => {
    expect(
      bootstrapClusterRef('my-cluster-kafka-bootstrap.other.svc.cluster.local:9093', 'kafka')
    ).toEqual({ name: 'my-cluster', namespace: 'other' });
  });

  it('uses the first Strimzi bootstrap address in a list', () => {
    expect(bootstrapClusterRef('broker.example.com:9092, prod-kafka-bootstrap:9092', 'ns')).toEqual(
      { name: 'prod', namespace: 'ns' }
    );
  });

  it('returns undefined for addresses outside Strimzi', () => {
    expect(bootstrapClusterRef('broker.example.com:9092', 'ns')).toBeUndefined();
    expect(bootstrapClusterRef('-kafka-bootstrap:9092', 'ns')).toBeUndefined();
    expect(bootstrapClusterRef(undefined, 'ns')).toBeUndefined();
  });
});
