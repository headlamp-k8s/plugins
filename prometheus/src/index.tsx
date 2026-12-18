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
  DefaultDetailsViewSection,
  registerDetailsViewHeaderActionsProcessor,
  registerDetailsViewSectionsProcessor,
  registerPluginSettings,
} from '@kinvolk/headlamp-plugin/lib';
import type { KubeObject } from '@kinvolk/headlamp-plugin/lib/lib/k8s/KubeObject';
import { KarpenterChart } from '../src/components/Chart/KarpenterChart/KarpenterChart';
import { getArgoCDApplicationChartConfigs } from './components/Chart/ArgoCDApplicationChart/ArgoCDApplicationChart';
import { CapiChart } from './components/Chart/CapiChart/CapiChart';
import { DiskMetricsChart } from './components/Chart/DiskMetricsChart/DiskMetricsChart';
import { GenericMetricsChart } from './components/Chart/GenericMetricsChart/GenericMetricsChart';
import { KedaChart } from './components/Chart/KedaChart/KedaChart';
import { KnativeChart } from './components/Chart/KnativeChart/KnativeChart';
import {
  getKnativeEventingTarget,
  type KnativeEventingTarget,
} from './components/Chart/KnativeEventingChart/eventingTarget';
import { KnativeEventingChart } from './components/Chart/KnativeEventingChart/KnativeEventingChart';
import { getKueueClusterQueueChartConfigs } from './components/Chart/KueueClusterQueueChart/KueueClusterQueueChart';
import { MetricsNamespace } from './components/Chart/MetricsNamespace';
import { getKafkaChartConfigs, StrimziChart } from './components/Chart/StrimziChart/StrimziChart';
import { TinkerbellChart } from './components/Chart/TinkerbellChart/TinkerbellChart';
import {
  getVolcanoQueueChartConfigs,
  VolcanoChart,
} from './components/Chart/VolcanoChart/VolcanoChart';
import {
  getClusterChartConfigs,
  getKubeadmControlPlaneChartConfigs,
  getMachineChartConfigs,
  getMachineDeploymentChartConfigs,
  getMachinePoolChartConfigs,
  getMachineSetChartConfigs,
} from './components/Config/capiChart/capiChartConfigs';
import { getTinkerbellController } from './components/Config/tinkerbellChart/tinkerbellQueries';
import { Settings } from './components/Settings/Settings';
import { VisibilityButton } from './components/VisibilityButton/VisibilityButton';
import {
  getNodeClaimChartConfigs,
  getNodePoolChartConfigs,
  PLUGIN_NAME,
  supportsPrometheusMetrics,
} from './util';

type SectionWithId = { id: string };

const hasSectionId = (section: unknown): section is SectionWithId =>
  typeof section === 'object' &&
  section !== null &&
  'id' in section &&
  typeof (section as SectionWithId).id === 'string';

function PrometheusMetrics(
  resource: KubeObject,
  knativeEventingTarget: KnativeEventingTarget | undefined
) {
  const resourceKind = resource.jsonData?.kind ?? resource.kind;

  if (!supportsPrometheusMetrics(resource)) {
    return null;
  }

  const tinkerbellController = getTinkerbellController(resource);
  if (tinkerbellController) {
    return <TinkerbellChart controller={tinkerbellController} />;
  }

  if (resourceKind === 'Pod' || resourceKind === 'Job' || resourceKind === 'CronJob') {
    return (
      <GenericMetricsChart
        cpuQuery={`sum(rate(container_cpu_usage_seconds_total{container!='',namespace='${resource.jsonData.metadata.namespace}',pod='${resource.jsonData.metadata.name}'}[1m])) by (pod,namespace)`}
        memoryQuery={`sum(container_memory_working_set_bytes{container!='',namespace='${resource.jsonData.metadata.namespace}',pod=~'${resource.jsonData.metadata.name}'}) by (pod,namespace)`}
        networkRxQuery={`sum(rate(container_network_receive_bytes_total{namespace='${resource.jsonData.metadata.namespace}',pod='${resource.jsonData.metadata.name}'}[1m])) by (pod,namespace)`}
        networkTxQuery={`sum(rate(container_network_transmit_bytes_total{namespace='${resource.jsonData.metadata.namespace}',pod='${resource.jsonData.metadata.name}'}[1m])) by (pod,namespace)`}
        filesystemReadQuery={`sum(rate(container_fs_reads_bytes_total{container!='',namespace='${resource.jsonData.metadata.namespace}',pod='${resource.jsonData.metadata.name}'}[1m])) by (pod,namespace)`}
        filesystemWriteQuery={`sum(rate(container_fs_writes_bytes_total{container!='',namespace='${resource.jsonData.metadata.namespace}',pod='${resource.jsonData.metadata.name}'}[1m])) by (pod,namespace)`}
      />
    );
  }
  if (
    resource.kind === 'Deployment' ||
    resource.kind === 'StatefulSet' ||
    resource.kind === 'DaemonSet' ||
    resource.kind === 'ReplicaSet'
  ) {
    return (
      <GenericMetricsChart
        cpuQuery={`sum(rate(container_cpu_usage_seconds_total{container!='',namespace='${resource.jsonData.metadata.namespace}',pod=~'${resource.jsonData.metadata.name}-.*'}[1m])) by (pod,namespace)`}
        memoryQuery={`sum(container_memory_working_set_bytes{container!='',namespace='${resource.jsonData.metadata.namespace}',pod=~'${resource.jsonData.metadata.name}-.*'}) by (pod,namespace)`}
        networkRxQuery={`sum(rate(container_network_receive_bytes_total{namespace='${resource.jsonData.metadata.namespace}',pod=~'${resource.jsonData.metadata.name}-.*'}[1m])) by (pod,namespace)`}
        networkTxQuery={`sum(rate(container_network_transmit_bytes_total{namespace='${resource.jsonData.metadata.namespace}',pod=~'${resource.jsonData.metadata.name}-.*'}[1m])) by (pod,namespace)`}
        filesystemReadQuery={`sum(rate(container_fs_reads_bytes_total{container!='',namespace='${resource.jsonData.metadata.namespace}',pod=~'${resource.jsonData.metadata.name}-.*'}[1m])) by (pod,namespace)`}
        filesystemWriteQuery={`sum(rate(container_fs_writes_bytes_total{container!='',namespace='${resource.jsonData.metadata.namespace}',pod=~'${resource.jsonData.metadata.name}-.*'}[1m])) by (pod,namespace)`}
      />
    );
  }

  if (resource.kind === 'PersistentVolumeClaim') {
    return (
      <DiskMetricsChart
        usageQuery={`sum(kubelet_volume_stats_used_bytes{namespace='${resource.jsonData.metadata.namespace}',persistentvolumeclaim='${resource.jsonData.metadata.name}'}) by (persistentvolumeclaim, namespace)`}
        capacityQuery={`sum(kubelet_volume_stats_capacity_bytes{namespace='${resource.jsonData.metadata.namespace}',persistentvolumeclaim='${resource.jsonData.metadata.name}'}) by (persistentvolumeclaim, namespace)`}
      />
    );
  }

  if (resource.kind === 'ScaledObject') {
    const namespace = resource.jsonData.metadata.namespace;
    const name = resource.jsonData.metadata.name;
    const hpaName = resource.jsonData.status.hpaName;
    const defaultMinReplicaCount = 0; // https://keda.sh/docs/latest/reference/scaledobject-spec/#minreplicacount
    const defaultMaxReplicaCount = 100; // https://keda.sh/docs/latest/reference/scaledobject-spec/#maxreplicacount

    return (
      <KedaChart
        scalerMetricsQuery={`keda_scaler_metrics_value{exported_namespace='${namespace}',scaledObject='${name}',type='scaledobject'}`}
        hpaReplicasQuery={`kube_horizontalpodautoscaler_status_current_replicas{namespace='${namespace}',horizontalpodautoscaler='${hpaName}'}`}
        minReplicaCount={resource.jsonData.spec.minReplicaCount ?? defaultMinReplicaCount}
        maxReplicaCount={resource.jsonData.spec.maxReplicaCount ?? defaultMaxReplicaCount}
      />
    );
  }

  if (resource.kind === 'ScaledJob') {
    const namespace = resource.jsonData.metadata.namespace;
    const name = resource.jsonData.metadata.name;
    const defaultMinReplicaCount = 0; // https://keda.sh/docs/latest/reference/scaledjob-spec/#minreplicacount
    const defaultMaxReplicaCount = 100; // https://keda.sh/docs/latest/reference/scaledjob-spec/#maxreplicacount

    return (
      <KedaChart
        scalerMetricsQuery={`keda_scaler_metrics_value{exported_namespace='${namespace}',scaledObject='${name}',type='scaledjob'}`}
        activeJobsQuery={`sum(kube_job_status_active{namespace='${namespace}',job_name=~"${name}-.*"})`}
        minReplicaCount={resource.jsonData.spec.minReplicaCount ?? defaultMinReplicaCount}
        maxReplicaCount={resource.jsonData.spec.maxReplicaCount ?? defaultMaxReplicaCount}
      />
    );
  }

  if (resource.kind === 'NodePool') {
    const name = resource.jsonData.metadata.name;

    return <KarpenterChart chartConfigs={getNodePoolChartConfigs(name)} defaultChart="usage" />;
  }

  if (resource.kind === 'NodeClaim') {
    const name = resource.jsonData.metadata.name;

    const nodepool = resource.jsonData.metadata.labels['karpenter.sh/nodepool'];

    return (
      <KarpenterChart
        chartConfigs={getNodeClaimChartConfigs(name, nodepool)}
        defaultChart="creation-rate"
      />
    );
  }
  if (resource.kind === 'Kafka') {
    const namespace = resource.jsonData.metadata.namespace;

    return (
      <StrimziChart chartConfigs={getKafkaChartConfigs(namespace)} defaultChart="throughput" />
    );
  }
  if (
    resourceKind === 'Service' &&
    resource.jsonData?.apiVersion?.startsWith('serving.knative.dev')
  ) {
    return (
      <KnativeChart
        namespace={resource.jsonData.metadata.namespace}
        serviceName={resource.jsonData.metadata.name}
      />
    );
  }

  if (
    resourceKind === 'Revision' &&
    resource.jsonData?.apiVersion?.startsWith('serving.knative.dev')
  ) {
    return (
      <KnativeChart
        namespace={resource.jsonData.metadata.namespace}
        serviceName={
          resource.jsonData.metadata.labels?.['serving.knative.dev/service'] ||
          resource.jsonData.metadata.name
        }
        revisionName={resource.jsonData.metadata.name}
      />
    );
  }

  if (knativeEventingTarget) {
    return <KnativeEventingChart target={knativeEventingTarget} cluster={resource.cluster} />;
  }

  if (
    resourceKind === 'Queue' &&
    resource.jsonData?.apiVersion === 'scheduling.volcano.sh/v1beta1'
  ) {
    const name = resource.jsonData.metadata.name;

    return <VolcanoChart chartConfigs={getVolcanoQueueChartConfigs(name)} defaultChart="cpu" />;
  }

  if (resourceKind === 'Application' && resource.jsonData?.apiVersion === 'argoproj.io/v1alpha1') {
    return (
      <VolcanoChart
        chartConfigs={getArgoCDApplicationChartConfigs(
          resource.jsonData.metadata.namespace,
          resource.jsonData.metadata.name
        )}
        defaultChart="sync-activity"
      />
    );
  }

  if (
    resourceKind === 'ClusterQueue' &&
    resource.jsonData?.apiVersion?.startsWith('kueue.x-k8s.io/')
  ) {
    return (
      <VolcanoChart
        chartConfigs={getKueueClusterQueueChartConfigs(
          resource.jsonData.metadata.name,
          resource.jsonData.spec?.resourceGroups
        )}
        defaultChart="workloads"
      />
    );
  }

  // cluster api resources
  if (resource.kind === 'Cluster') {
    const name = resource.jsonData.metadata.name;
    const namespace = resource.jsonData.metadata.namespace;

    return (
      <CapiChart chartConfigs={getClusterChartConfigs(name, namespace)} defaultChart="cache" />
    );
  }

  if (resource.kind === 'MachineDeployment') {
    return <CapiChart chartConfigs={getMachineDeploymentChartConfigs()} defaultChart="reconcile" />;
  }

  if (resource.kind === 'MachineSet') {
    return <CapiChart chartConfigs={getMachineSetChartConfigs()} defaultChart="reconcile" />;
  }

  if (resource.kind === 'Machine') {
    return <CapiChart chartConfigs={getMachineChartConfigs()} defaultChart="reconcile" />;
  }

  if (resource.kind === 'MachinePool') {
    return <CapiChart chartConfigs={getMachinePoolChartConfigs()} defaultChart="reconcile" />;
  }

  if (resource.kind === 'KubeadmControlPlane') {
    return (
      <CapiChart chartConfigs={getKubeadmControlPlaneChartConfigs()} defaultChart="reconcile" />
    );
  }
  return null;
}

registerPluginSettings(PLUGIN_NAME, Settings, true);

registerDetailsViewSectionsProcessor(function addSubheaderSection(resource, sections) {
  // Ignore if there is no resource.
  if (!resource) {
    return sections;
  }

  const prometheusSection = 'prom_metrics';
  if (
    sections.findIndex(section => hasSectionId(section) && section.id === prometheusSection) !== -1
  ) {
    return sections;
  }

  const detailsHeaderIdx = sections.findIndex(
    section => hasSectionId(section) && section.id === DefaultDetailsViewSection.MAIN_HEADER
  );
  // There is no header, so we do nothing.
  if (detailsHeaderIdx === -1) {
    return sections;
  }

  const knativeEventingTarget = getKnativeEventingTarget(resource);
  const prometheusMetricsSection = PrometheusMetrics(resource, knativeEventingTarget);
  if (!prometheusMetricsSection) {
    return sections;
  }

  // We place our custom section after the header.
  sections.splice(detailsHeaderIdx + 1, 0, {
    id: prometheusSection,
    section: (
      <MetricsNamespace
        cluster={knativeEventingTarget ? resource.cluster : undefined}
        namespace={resource.jsonData.metadata.namespace}
      >
        {prometheusMetricsSection}
      </MetricsNamespace>
    ),
  });

  return sections;
});

registerDetailsViewHeaderActionsProcessor(function addPrometheusMetricsButton(resource, actions) {
  // Ignore if there is no resource.
  if (!resource) {
    return actions;
  }

  const prometheusAction = 'prom_metrics';
  // If the action is already there, we do nothing.
  if (actions.findIndex(action => action.id === prometheusAction) !== -1) {
    return actions;
  }

  // If the action is not supposed to be added, we do nothing.
  if (!supportsPrometheusMetrics(resource)) {
    return actions;
  }

  const cluster = getKnativeEventingTarget(resource) ? resource.cluster : undefined;
  actions.splice(0, 0, {
    id: prometheusAction,
    action: <VisibilityButton resource={resource} cluster={cluster} />,
  });

  return actions;
});
