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

import { getSavedConfigurations } from '@headlamp-k8s/ai-common/providers/savedConfigs';
import { AiUiI18nProvider } from '@headlamp-k8s/ai-ui/AiUiI18nProvider';
import AIPanelBase from '@headlamp-k8s/ai-ui/components/panel/AIPanelComponent';
import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import React from 'react';
import { ClusterChangeNotifier } from '../../hooks/useClusterChangeNotifier';
import AIPrompt from '../../modal';
import { useGlobalState, usePluginConfig } from '../../pluginState';

/**
 * Thin wrapper around the ai-ui AIPanelComponent that injects
 * headlamp-plugin-dependent values (global state, config store,
 * cluster change notifier, and the main AI prompt).
 */
const AIPanelComponent = React.memo(() => {
  const pluginState = useGlobalState();
  const conf = usePluginConfig();
  const { i18n } = useTranslation();

  const savedConfigData = React.useMemo(() => {
    return getSavedConfigurations(conf);
  }, [conf]);

  const hasAnyValidConfig = savedConfigData.providers && savedConfigData.providers.length > 0;

  return (
    <AiUiI18nProvider i18n={i18n}>
      <AIPanelBase
        isOpen={pluginState.isUIPanelOpen}
        hasValidConfig={!!hasAnyValidConfig}
        clusterNotifier={<ClusterChangeNotifier />}
      >
        <AIPrompt
          openPopup={pluginState.isUIPanelOpen}
          setOpenPopup={pluginState.setIsUIPanelOpen}
          pluginSettings={conf}
          width="100%"
        />
      </AIPanelBase>
    </AiUiI18nProvider>
  );
});

AIPanelComponent.displayName = 'AIPanelComponent';

export default AIPanelComponent;
