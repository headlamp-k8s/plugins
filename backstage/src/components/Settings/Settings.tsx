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
  const adminSettings = useSelector((state: any) => state.adminSettings);

  useEffect(() => {
    if (Object.keys(clusters).length > 0 && !selectedCluster) {
      setSelectedCluster(Object.keys(clusters)[0]);
    }
  }, [clusters, selectedCluster]);

  useEffect(() => {
    const managed =
      isClusterSettingHidden(selectedCluster) || isClusterSettingDisabled(selectedCluster);
    const selectedClusterData = managed
      ? resolveClusterConfig(data, selectedCluster) || {}
      : data?.[selectedCluster] || {};
    if (selectedClusterData.backstageUrl) {
      setValidUrl(isValidBackstageBaseUrl(selectedClusterData.backstageUrl));
    } else {
      setValidUrl(false);
    }
  }, [adminSettings, data, selectedCluster]);

  const handleUrlChange = useCallback(
    (newURL: string) => {
      if (adminControlled) return;
      const newData = {
        ...data,
        [selectedCluster]: {
          ...data?.[selectedCluster],
          backstageUrl: newURL,
        },
      };

      // Remove the config if the URLs are empty
      for (const [clusterName, clusterData] of Object.entries(newData)) {
        if (!clusterData.backstageUrl) {
          delete newData[clusterName];
        }
      }

      onDataChange?.(newData);
      setValidUrl(isValidBackstageBaseUrl(newURL));
    },
    [adminControlled, data, onDataChange, selectedCluster]
  );
  const effectiveClusterConfig = resolveClusterConfig(data, selectedCluster);
  const adminControlled =
    isClusterSettingHidden(selectedCluster) || isClusterSettingDisabled(selectedCluster);
  const displayData = adminControlled
    ? selectedCluster
      ? { ...data, [selectedCluster]: effectiveClusterConfig || {} }
      : data
    : data;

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
