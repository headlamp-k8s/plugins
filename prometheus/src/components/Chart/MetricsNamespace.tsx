import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { createContext, ReactNode } from 'react';
import { getConfigStore } from '../../util';

export const MetricsNamespaceContext = createContext<string | undefined>(undefined);

export function MetricsNamespace({
  cluster,
  namespace,
  children,
}: {
  cluster?: string;
  namespace?: string;
  children: ReactNode;
}) {
  const currentCluster = K8s.useCluster();
  const metricsCluster = cluster || currentCluster;
  const useConfig = getConfigStore().useConfig();
  const config = useConfig();

  return (
    <MetricsNamespaceContext.Provider
      value={config?.[metricsCluster]?.namespaceQueryParam ? namespace : undefined}
    >
      {children}
    </MetricsNamespaceContext.Provider>
  );
}
