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

import { Icon } from '@iconify/react';
import {
  registerDetailsViewSection,
  registerKindIcon,
  registerKubeObjectGlance,
  registerMapSource,
  registerResourceTableColumnsProcessor,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import AdmissionCheckDetail from './components/admissionchecks/Detail';
import AdmissionCheckList from './components/admissionchecks/List';
import ClusterQueueDetail from './components/clusterqueues/Detail';
import ClusterQueueList from './components/clusterqueues/List';
import CohortDetail from './components/cohorts/Detail';
import CohortList from './components/cohorts/List';
import { processJobsTableColumns } from './components/jobs/kueueJobColumns';
import KueueJobSection from './components/jobs/KueueJobSection';
import LocalQueueDetail from './components/localqueues/Detail';
import LocalQueueList from './components/localqueues/List';
import MultiKueueConfigDetail from './components/multikueueconfigs/Detail';
import MultiKueueConfigList from './components/multikueueconfigs/List';
import KueueOverview from './components/overview/Overview';
import ProvisioningRequestConfigDetail from './components/provisioningrequestconfigs/Detail';
import ProvisioningRequestConfigList from './components/provisioningrequestconfigs/List';
import ResourceFlavorDetail from './components/resourceflavors/Detail';
import ResourceFlavorList from './components/resourceflavors/List';
import WorkloadPriorityClassDetail from './components/workloadpriorityclasses/Detail';
import WorkloadPriorityClassList from './components/workloadpriorityclasses/List';
import WorkloadDetail from './components/workloads/Detail';
import WorkloadList from './components/workloads/List';
import { KueueGlance } from './map/KueueGlance';
import { kueueIconName, kueueMapSource } from './map/kueueMapSource';
import { kueueApiGroup } from './utils/kueueApi';
import { kueueRouteNames, kueueRoutePaths } from './utils/kueueRoutes';

registerSidebarEntry({
  parent: null,
  name: 'kueue',
  label: 'Kueue',
  icon: kueueIconName,
  url: kueueRoutePaths.overview,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-overview',
  label: 'Overview',
  url: kueueRoutePaths.overview,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-admissionchecks',
  label: 'AdmissionChecks',
  url: kueueRoutePaths.admissionChecksList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-clusterqueues',
  label: 'ClusterQueues',
  url: kueueRoutePaths.clusterQueuesList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-cohorts',
  label: 'Cohorts',
  url: kueueRoutePaths.cohortsList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-localqueues',
  label: 'LocalQueues',
  url: kueueRoutePaths.localQueuesList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-multikueueconfigs',
  label: 'MultiKueueConfigs',
  url: kueueRoutePaths.multiKueueConfigsList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-provisioningrequestconfigs',
  label: 'ProvisioningRequestConfigs',
  url: kueueRoutePaths.provisioningRequestConfigsList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-resourceflavors',
  label: 'ResourceFlavors',
  url: kueueRoutePaths.resourceFlavorsList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-workloadpriorityclasses',
  label: 'WorkloadPriorityClasses',
  url: kueueRoutePaths.workloadPriorityClassesList,
});

registerSidebarEntry({
  parent: 'kueue',
  name: 'kueue-workloads',
  label: 'Workloads',
  url: kueueRoutePaths.workloadsList,
});

registerRoute({
  path: kueueRoutePaths.overview,
  sidebar: 'kueue-overview',
  name: kueueRouteNames.overview,
  exact: true,
  component: () => <KueueOverview />,
});

registerRoute({
  path: kueueRoutePaths.admissionChecksList,
  sidebar: 'kueue-admissionchecks',
  name: kueueRouteNames.admissionChecksList,
  exact: true,
  component: () => <AdmissionCheckList />,
});

registerRoute({
  path: kueueRoutePaths.admissionCheckDetail,
  sidebar: 'kueue-admissionchecks',
  name: kueueRouteNames.admissionCheckDetail,
  exact: true,
  component: () => <AdmissionCheckDetail />,
});

registerRoute({
  path: kueueRoutePaths.clusterQueuesList,
  sidebar: 'kueue-clusterqueues',
  name: kueueRouteNames.clusterQueuesList,
  exact: true,
  component: () => <ClusterQueueList />,
});

registerRoute({
  path: kueueRoutePaths.clusterQueueDetail,
  sidebar: 'kueue-clusterqueues',
  name: kueueRouteNames.clusterQueueDetail,
  exact: true,
  component: () => <ClusterQueueDetail />,
});

registerRoute({
  path: kueueRoutePaths.cohortsList,
  sidebar: 'kueue-cohorts',
  name: kueueRouteNames.cohortsList,
  exact: true,
  component: () => <CohortList />,
});

registerRoute({
  path: kueueRoutePaths.cohortDetail,
  sidebar: 'kueue-cohorts',
  name: kueueRouteNames.cohortDetail,
  exact: true,
  component: () => <CohortDetail />,
});

registerRoute({
  path: kueueRoutePaths.localQueuesList,
  sidebar: 'kueue-localqueues',
  name: kueueRouteNames.localQueuesList,
  exact: true,
  component: () => <LocalQueueList />,
});

registerRoute({
  path: kueueRoutePaths.localQueueDetail,
  sidebar: 'kueue-localqueues',
  name: kueueRouteNames.localQueueDetail,
  exact: true,
  component: () => <LocalQueueDetail />,
});

registerRoute({
  path: kueueRoutePaths.multiKueueConfigsList,
  sidebar: 'kueue-multikueueconfigs',
  name: kueueRouteNames.multiKueueConfigsList,
  exact: true,
  component: () => <MultiKueueConfigList />,
});

registerRoute({
  path: kueueRoutePaths.multiKueueConfigDetail,
  sidebar: 'kueue-multikueueconfigs',
  name: kueueRouteNames.multiKueueConfigDetail,
  exact: true,
  component: () => <MultiKueueConfigDetail />,
});

registerRoute({
  path: kueueRoutePaths.provisioningRequestConfigsList,
  sidebar: 'kueue-provisioningrequestconfigs',
  name: kueueRouteNames.provisioningRequestConfigsList,
  exact: true,
  component: () => <ProvisioningRequestConfigList />,
});

registerRoute({
  path: kueueRoutePaths.provisioningRequestConfigDetail,
  sidebar: 'kueue-provisioningrequestconfigs',
  name: kueueRouteNames.provisioningRequestConfigDetail,
  exact: true,
  component: () => <ProvisioningRequestConfigDetail />,
});

registerRoute({
  path: kueueRoutePaths.resourceFlavorsList,
  sidebar: 'kueue-resourceflavors',
  name: kueueRouteNames.resourceFlavorsList,
  exact: true,
  component: () => <ResourceFlavorList />,
});

registerRoute({
  path: kueueRoutePaths.resourceFlavorDetail,
  sidebar: 'kueue-resourceflavors',
  name: kueueRouteNames.resourceFlavorDetail,
  exact: true,
  component: () => <ResourceFlavorDetail />,
});

registerRoute({
  path: kueueRoutePaths.workloadPriorityClassesList,
  sidebar: 'kueue-workloadpriorityclasses',
  name: kueueRouteNames.workloadPriorityClassesList,
  exact: true,
  component: () => <WorkloadPriorityClassList />,
});

registerRoute({
  path: kueueRoutePaths.workloadPriorityClassDetail,
  sidebar: 'kueue-workloadpriorityclasses',
  name: kueueRouteNames.workloadPriorityClassDetail,
  exact: true,
  component: () => <WorkloadPriorityClassDetail />,
});

registerRoute({
  path: kueueRoutePaths.workloadsList,
  sidebar: 'kueue-workloads',
  name: kueueRouteNames.workloadsList,
  exact: true,
  component: () => <WorkloadList />,
});

registerRoute({
  path: kueueRoutePaths.workloadDetail,
  sidebar: 'kueue-workloads',
  name: kueueRouteNames.workloadDetail,
  exact: true,
  component: () => <WorkloadDetail />,
});

registerDetailsViewSection(KueueJobSection);
registerResourceTableColumnsProcessor({
  id: 'kueue-jobs-columns',
  processor: processJobsTableColumns,
});

registerMapSource(kueueMapSource);
registerKubeObjectGlance({ id: 'kueue-glance', component: KueueGlance });
['Workload', 'LocalQueue', 'ClusterQueue', 'Cohort', 'ResourceFlavor'].forEach(kind =>
  registerKindIcon(
    kind,
    { icon: <Icon icon={kueueIconName} width="70%" height="70%" /> },
    kueueApiGroup
  )
);
