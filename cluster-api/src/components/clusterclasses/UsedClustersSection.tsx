import {
  Link,
  Loader,
  SectionBox,
  SimpleTable,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { Cluster } from '../../resources/cluster';
import { clusterUsesClass } from '../../utils/clusterClass';
import { getPhaseStatus } from '../common/util';

/**
 * Props for the UsedClustersSection component.
 * @property clusterClassName The name of the ClusterClass being used
 * @property namespace The namespace where the ClusterClass is defined
 * @property cluster The Headlamp cluster the ClusterClass was loaded from
 */
export interface UsedClustersSectionProps {
  clusterClassName: string;
  namespace?: string;
  cluster?: string;
}

/**
 * Renders a section listing clusters that use this ClusterClass.
 *
 * Clusters in any namespace can use the class (`classRef.namespace` in v1beta2,
 * `classNamespace` in v1beta1), so Clusters are listed in every namespace and kept when their
 * resolved class name and namespace match. Only Clusters in the ClusterClass's own Headlamp
 * cluster are listed.
 *
 * @param props UsedClustersSectionProps
 * @returns SectionBox with clusters using the ClusterClass
 */
export function UsedClustersSection({
  clusterClassName,
  namespace,
  cluster,
}: UsedClustersSectionProps) {
  const [clusters, error] = Cluster.useList({ cluster });

  const usedBy = useMemo(() => {
    if (!clusters) return [];
    return clusters.filter(c => clusterUsesClass(c.jsonData, clusterClassName, namespace));
  }, [clusters, clusterClassName, namespace]);

  if (error) return null;
  if (!clusters) return <Loader title="Checking for clusters..." />;
  if (usedBy.length === 0) return null;

  return (
    <SectionBox title="Clusters">
      <SimpleTable
        data={usedBy}
        columns={[
          {
            label: 'Name',
            getter: (c: Cluster) => <Link kubeObject={c}>{c.metadata.name}</Link>,
          },
          {
            label: 'Namespace',
            getter: (c: Cluster) => c.metadata.namespace,
          },
          {
            label: 'Phase',
            getter: (c: Cluster) => (
              <StatusLabel status={getPhaseStatus(c.status?.phase)}>
                {c.status?.phase || 'Unknown'}
              </StatusLabel>
            ),
          },
        ]}
      />
    </SectionBox>
  );
}
