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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import React, { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  isClusterSettingDisabled,
  isClusterSettingHidden,
  isValidBackstageBaseUrl,
  resolveClusterConfig,
} from '../../utils';
import { SettingsData, SettingsPure } from './SettingsPure';

interface SettingsProps {
  data?: SettingsData;
  onDataChange?: (newData: SettingsData) => void;
}

export const Settings: React.FC<SettingsProps> = ({ data = {}, onDataChange }) => {
  const clusters = K8s.useClustersConf() || {};
  const [selectedCluster, setSelectedCluster] = useState('');
  const [validUrl, setValidUrl] = useState(false);
  // Clusters whose URL the user edited on this page, so a cleared field stays empty while editing.
  const [editedClusters, setEditedClusters] = useState<Record<string, boolean>>({});
  const adminSettings = useSelector((state: any) => state.adminSettings);
  /** The configuration shown for a cluster: the user's draft once it has one, else the effective one. */
  const shownClusterConfig = (cluster: string) => {
    const effective = resolveClusterConfig(data, cluster) || {};
    if (isClusterSettingHidden(cluster) || isClusterSettingDisabled(cluster)) return effective;
    const draft = Object.prototype.hasOwnProperty.call(data, cluster) ? data[cluster] : undefined;
    const hasDraft = draft?.backstageUrl !== undefined || editedClusters[cluster] === true;
    return hasDraft ? draft || {} : effective;
  };
  const adminControlled =
    isClusterSettingHidden(selectedCluster) || isClusterSettingDisabled(selectedCluster);
  const displayedClusterConfig = shownClusterConfig(selectedCluster);

  useEffect(() => {
    if (Object.keys(clusters).length > 0 && !selectedCluster) {
      setSelectedCluster(Object.keys(clusters)[0]);
    }
  }, [clusters, selectedCluster]);

  useEffect(() => {
    if (displayedClusterConfig.backstageUrl) {
      setValidUrl(isValidBackstageBaseUrl(displayedClusterConfig.backstageUrl));
    } else {
      setValidUrl(false);
    }
  }, [adminSettings, displayedClusterConfig.backstageUrl, selectedCluster]);

  const handleUrlChange = useCallback(
    (newURL: string) => {
      if (adminControlled) return;
      const clusterConfig = { ...data?.[selectedCluster] };
      // An empty URL is not schema-valid, so a cleared field removes the user's URL
      // instead of saving "". The administrator default, if any, then applies again.
      if (newURL === '') {
        delete clusterConfig.backstageUrl;
      } else {
        clusterConfig.backstageUrl = newURL;
      }
      onDataChange?.({ ...data, [selectedCluster]: clusterConfig });
      setEditedClusters(edited => ({ ...edited, [selectedCluster]: true }));
      setValidUrl(isValidBackstageBaseUrl(newURL));
    },
    [adminControlled, data, onDataChange, selectedCluster]
  );
  // Every cluster is resolved the same way, so the ✓ marks do not depend on the selection.
  const displayData: SettingsData = {};
  for (const cluster of Object.keys(clusters)) {
    const config = shownClusterConfig(cluster);
    if (config.backstageUrl) {
      displayData[cluster] = config;
    }
  }

  return (
    <SettingsPure
      data={displayData}
      clusters={clusters}
      selectedCluster={selectedCluster}
      validUrl={validUrl}
      hidden={isClusterSettingHidden(selectedCluster)}
      disabled={isClusterSettingDisabled(selectedCluster)}
      onClusterChange={setSelectedCluster}
      onUrlChange={handleUrlChange}
    />
  );
};
