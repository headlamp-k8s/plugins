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

/**
 * Velero plugin entry point — Phase 1 coverage panels, Phase 2 Schedules/Backups/
 * Restores, Phase 3 BSL/VSL/BackupRepository + CSI datamover detail sections,
 * Phase 4 create/pause actions, Phase 5 overview dashboard, Phase 6 map.
 */
import {
  registerDetailsViewSectionsProcessor,
  registerMapSource,
  registerPluginSettings,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import type Deployment from '@kinvolk/headlamp-plugin/lib/K8s/deployment';
import type Namespace from '@kinvolk/headlamp-plugin/lib/K8s/namespace';
import type PersistentVolumeClaim from '@kinvolk/headlamp-plugin/lib/K8s/persistentVolumeClaim';
import type StatefulSet from '@kinvolk/headlamp-plugin/lib/K8s/statefulSet';
import {
  DeploymentBackupCoveragePanel,
  NamespaceVeleroBackupCoveragePanel,
  PersistentVolumeClaimBackupCoveragePanel,
  StatefulSetBackupCoveragePanel,
} from './components/BackupCoveragePanel';
import BackupRepositoryDetail from './components/backuprepositories/Detail';
import BackupRepositoryList from './components/backuprepositories/List';
import BackupDetail from './components/backups/Detail';
import BackupList from './components/backups/List';
import BslDetail from './components/bsl/Detail';
import BslList from './components/bsl/List';
import VeleroDashboard from './components/dashboard/Dashboard';
import RestoreDetail from './components/restores/Detail';
import RestoreList from './components/restores/List';
import ScheduleDetail from './components/schedules/Detail';
import ScheduleList from './components/schedules/List';
import VslDetail from './components/vsl/Detail';
import VslList from './components/vsl/List';
import { hasSchemaSettingsAPI, PLUGIN_NAME } from './config';
import { veleroMapSource } from './mapView';
import { Settings } from './settings';
import { veleroRouteNames, veleroRoutePaths } from './utils/veleroRoutes';
import { registerVeleroIcon, veleroIconName } from './veleroIcon';

// Older Headlamp releases do not render package schemas. Keep the legacy
// component registered only on those hosts; the new host generates the form.
if (!hasSchemaSettingsAPI()) {
  registerPluginSettings(PLUGIN_NAME, Settings, true);
}
registerVeleroIcon();
registerMapSource(veleroMapSource);

// ---- Phase 2–5: sidebar + routes ----

registerSidebarEntry({
  parent: null,
  name: 'velero',
  label: 'Velero',
  icon: veleroIconName,
  url: veleroRoutePaths.dashboard,
});

registerSidebarEntry({
  parent: 'velero',
  name: 'velero-overview',
  label: 'Overview',
  url: veleroRoutePaths.dashboard,
});

registerSidebarEntry({
  parent: 'velero',
  name: 'velero-schedules',
  label: 'Schedules',
  url: veleroRoutePaths.schedulesList,
});

registerSidebarEntry({
  parent: 'velero',
  name: 'velero-backups',
  label: 'Backups',
  url: veleroRoutePaths.backupsList,
});

registerSidebarEntry({
  parent: 'velero',
  name: 'velero-restores',
  label: 'Restores',
  url: veleroRoutePaths.restoresList,
});

registerSidebarEntry({
  parent: 'velero',
  name: 'velero-bsl',
  label: 'Storage Locations',
  url: veleroRoutePaths.bslList,
});

registerSidebarEntry({
  parent: 'velero',
  name: 'velero-vsl',
  label: 'Volume Snapshots',
  url: veleroRoutePaths.vslList,
});

registerSidebarEntry({
  parent: 'velero',
  name: 'velero-backuprepositories',
  label: 'Backup Repositories',
  url: veleroRoutePaths.backupRepositoriesList,
});

registerRoute({
  path: veleroRoutePaths.dashboard,
  sidebar: 'velero-overview',
  name: veleroRouteNames.dashboard,
  exact: true,
  component: () => <VeleroDashboard />,
});

registerRoute({
  path: veleroRoutePaths.schedulesList,
  sidebar: 'velero-schedules',
  name: veleroRouteNames.schedulesList,
  exact: true,
  component: () => <ScheduleList />,
});

registerRoute({
  path: veleroRoutePaths.scheduleDetail,
  sidebar: 'velero-schedules',
  name: veleroRouteNames.scheduleDetail,
  exact: true,
  component: () => <ScheduleDetail />,
});

registerRoute({
  path: veleroRoutePaths.backupsList,
  sidebar: 'velero-backups',
  name: veleroRouteNames.backupsList,
  exact: true,
  component: () => <BackupList />,
});

registerRoute({
  path: veleroRoutePaths.backupDetail,
  sidebar: 'velero-backups',
  name: veleroRouteNames.backupDetail,
  exact: true,
  component: () => <BackupDetail />,
});

registerRoute({
  path: veleroRoutePaths.restoresList,
  sidebar: 'velero-restores',
  name: veleroRouteNames.restoresList,
  exact: true,
  component: () => <RestoreList />,
});

registerRoute({
  path: veleroRoutePaths.restoreDetail,
  sidebar: 'velero-restores',
  name: veleroRouteNames.restoreDetail,
  exact: true,
  component: () => <RestoreDetail />,
});

registerRoute({
  path: veleroRoutePaths.bslList,
  sidebar: 'velero-bsl',
  name: veleroRouteNames.bslList,
  exact: true,
  component: () => <BslList />,
});

registerRoute({
  path: veleroRoutePaths.bslDetail,
  sidebar: 'velero-bsl',
  name: veleroRouteNames.bslDetail,
  exact: true,
  component: () => <BslDetail />,
});

registerRoute({
  path: veleroRoutePaths.vslList,
  sidebar: 'velero-vsl',
  name: veleroRouteNames.vslList,
  exact: true,
  component: () => <VslList />,
});

registerRoute({
  path: veleroRoutePaths.vslDetail,
  sidebar: 'velero-vsl',
  name: veleroRouteNames.vslDetail,
  exact: true,
  component: () => <VslDetail />,
});

registerRoute({
  path: veleroRoutePaths.backupRepositoriesList,
  sidebar: 'velero-backuprepositories',
  name: veleroRouteNames.backupRepositoriesList,
  exact: true,
  component: () => <BackupRepositoryList />,
});

registerRoute({
  path: veleroRoutePaths.backupRepositoryDetail,
  sidebar: 'velero-backuprepositories',
  name: veleroRouteNames.backupRepositoryDetail,
  exact: true,
  component: () => <BackupRepositoryDetail />,
});

// ---- Phase 1: detail-view coverage panels ----

const VELERO_COVERAGE_SECTION_ID = 'velero-backup-coverage';
registerDetailsViewSectionsProcessor(function addVeleroBackupCoverageSection(resource, sections) {
  if (resource?.kind === 'Deployment') {
    sections.push({
      id: VELERO_COVERAGE_SECTION_ID,
      section: <DeploymentBackupCoveragePanel resource={resource as Deployment} />,
    });
  }

  if (resource?.kind === 'StatefulSet') {
    sections.push({
      id: VELERO_COVERAGE_SECTION_ID,
      section: <StatefulSetBackupCoveragePanel resource={resource as StatefulSet} />,
    });
  }

  if (resource?.kind === 'PersistentVolumeClaim') {
    sections.push({
      id: VELERO_COVERAGE_SECTION_ID,
      section: (
        <PersistentVolumeClaimBackupCoveragePanel resource={resource as PersistentVolumeClaim} />
      ),
    });
  }

  if (resource?.kind === 'Namespace') {
    sections.push({
      id: VELERO_COVERAGE_SECTION_ID,
      section: <NamespaceVeleroBackupCoveragePanel resource={resource as Namespace} />,
    });
  }

  return sections;
});
