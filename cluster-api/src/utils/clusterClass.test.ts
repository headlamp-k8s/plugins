import { describe, expect, it } from 'vitest';
import type { ClusterApiCluster } from '../resources/cluster';
import { clusterUsesClass, getClusterClassName, getClusterClassNamespace } from './clusterClass';

/** A Cluster in `namespace` whose topology is `topology`. */
function cluster(namespace: string, topology?: Record<string, unknown>) {
  return { metadata: { name: 'workload', namespace }, spec: { topology } } as ClusterApiCluster;
}

describe('getClusterClassNamespace', () => {
  it('reads classRef.namespace (v1beta2)', () => {
    expect(
      getClusterClassNamespace(cluster('team-a', { classRef: { name: 'qs', namespace: 'shared' } }))
    ).toBe('shared');
  });

  it('reads classNamespace (v1beta1)', () => {
    expect(
      getClusterClassNamespace(cluster('team-a', { class: 'qs', classNamespace: 'shared' }))
    ).toBe('shared');
  });

  it("defaults to the Cluster's own namespace", () => {
    expect(getClusterClassNamespace(cluster('team-a', { class: 'qs' }))).toBe('team-a');
    expect(getClusterClassNamespace(cluster('team-a', { classRef: { name: 'qs' } }))).toBe(
      'team-a'
    );
  });
});

describe('getClusterClassName', () => {
  it('reads classRef.name (v1beta2) or class (v1beta1)', () => {
    expect(getClusterClassName(cluster('a', { classRef: { name: 'qs-v2' } }))).toBe('qs-v2');
    expect(getClusterClassName(cluster('a', { class: 'qs-v1' }))).toBe('qs-v1');
  });

  it('is undefined without a managed topology', () => {
    expect(getClusterClassName(cluster('a'))).toBeUndefined();
  });
});

describe('clusterUsesClass', () => {
  it('matches a Cluster that uses the class from another namespace', () => {
    const teamA = cluster('team-a', { classRef: { name: 'quick-start', namespace: 'shared' } });

    expect(clusterUsesClass(teamA, 'quick-start', 'shared')).toBe(true);
    expect(clusterUsesClass(teamA, 'quick-start', 'team-a')).toBe(false);
  });

  it('does not match a same-named class in another namespace', () => {
    const inShared = cluster('shared', { classRef: { name: 'quick-start', namespace: 'other' } });

    expect(clusterUsesClass(inShared, 'quick-start', 'shared')).toBe(false);
    expect(clusterUsesClass(inShared, 'quick-start', 'other')).toBe(true);
  });

  it('matches a v1beta1 Cluster using a class in its own namespace', () => {
    expect(
      clusterUsesClass(cluster('shared', { class: 'quick-start' }), 'quick-start', 'shared')
    ).toBe(true);
  });

  it('does not match a Cluster without a topology', () => {
    expect(clusterUsesClass(cluster('shared'), 'quick-start', 'shared')).toBe(false);
  });
});
