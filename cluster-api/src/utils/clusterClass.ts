import type { ClusterApiCluster } from '../resources/cluster';

/**
 * Returns the namespace of the ClusterClass a Cluster's topology uses: classRef.namespace
 * (v1beta2) or classNamespace (v1beta1), and the Cluster's own namespace when neither is set.
 *
 * @param item - The Cluster resource.
 */
export function getClusterClassNamespace(item: ClusterApiCluster | null | undefined) {
  const topology = item?.spec?.topology;
  return topology?.classRef?.namespace || topology?.classNamespace || item?.metadata?.namespace;
}

/**
 * Returns the name of the ClusterClass a Cluster's topology uses: classRef.name (v1beta2)
 * or class (v1beta1), or undefined when the Cluster has no managed topology.
 *
 * @param item - The Cluster resource.
 */
export function getClusterClassName(item: ClusterApiCluster | null | undefined) {
  const topology = item?.spec?.topology;
  return topology?.classRef?.name || topology?.class || undefined;
}

/**
 * Whether a Cluster uses the ClusterClass with the given name and namespace, resolving the
 * class namespace the way Cluster API does. A same-named class in another namespace is a
 * different ClusterClass.
 *
 * @param item - The Cluster resource.
 * @param className - The ClusterClass name.
 * @param classNamespace - The ClusterClass namespace.
 */
export function clusterUsesClass(
  item: ClusterApiCluster | null | undefined,
  className: string,
  classNamespace: string | undefined
) {
  return (
    getClusterClassName(item) === className && getClusterClassNamespace(item) === classNamespace
  );
}
