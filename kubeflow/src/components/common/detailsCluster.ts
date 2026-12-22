import { getCluster } from '@kinvolk/headlamp-plugin/lib/Utils';

/**
 * The cluster of the object a details page shows, for scoping its related lists.
 *
 * With several clusters selected, `useList()` without a cluster lists from all of them, so
 * a details page would show a same-named object's Pods, Jobs or Runs from another cluster.
 * In the Map's side panel the object comes with its cluster (`node.kubeObject.cluster`).
 * On a details route the object's cluster is the first cluster in the URL, which
 * Headlamp's Name links set to the row's cluster.
 *
 * @param node - The Map node the page is shown for, if any.
 * @returns The object's cluster, or undefined when Headlamp has no cluster in context.
 */
export function getDetailsCluster(node?: {
  kubeObject?: { cluster?: string };
}): string | undefined {
  return node?.kubeObject?.cluster || getCluster() || undefined;
}
