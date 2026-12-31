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
import AIAssistantToggle from '@headlamp-k8s/ai-ui/components/appbar/AIAssistantToggle';
import { AI_ASSISTANT_ICON } from '@headlamp-k8s/ai-ui/icons/aiAssistantIcon';
import { isAksDesktopHost } from '@headlamp-k8s/ai-ui/mcp/host';
import { Headlamp, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { getCluster } from '@kinvolk/headlamp-plugin/lib/Utils';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import { useHistory } from 'react-router-dom';
import { checkHolmesAgentHealth } from '../../holmesClient';
import { getSettingsURL, pluginStore, useGlobalState, usePluginConfig } from '../../pluginState';

/**
 * App-bar button for the AI Assistant.
 *
 * Renders a toggle button in the Headlamp top bar that opens/closes the AI
 * panel. When no AI model provider has been configured (and the Holmes agent
 * is unavailable), it shows a one-time configuration popover prompting the
 * user to open settings.
 */
export default function HeadlampAIPrompt() {
  const pluginState = useGlobalState();
  const savedConfigs = usePluginConfig();
  const { t, i18n } = useTranslation();
  const history = useHistory();
  const theme = useTheme();
  const [showPopover, setShowPopover] = React.useState(false);

  // Match the color the Headlamp AppBar uses for its own text/icons so the
  // logo is legible on any navbar background (light or dark theme).
  const navbarPalette = (theme.palette as { navbar?: { background?: string; color?: string } })
    .navbar;
  const navbarBackground = navbarPalette?.background ?? theme.palette.background.default;
  const iconColor = navbarPalette?.color ?? theme.palette.getContrastText(navbarBackground);

  const hasShownPopover = savedConfigs?.configPopoverShown || false;

  const savedConfigData = React.useMemo(() => {
    return getSavedConfigurations(savedConfigs);
  }, [savedConfigs]);

  const hasAnyValidConfig = savedConfigData.providers && savedConfigData.providers.length > 0;

  const [isAgentAvailable, setIsAgentAvailable] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    if (isAksDesktopHost(Headlamp.prototype.getProductName())) {
      setIsAgentAvailable(false);
      return;
    }
    const cluster = getCluster();
    if (!cluster) {
      setIsAgentAvailable(false);
      return;
    }
    checkHolmesAgentHealth(cluster, savedConfigs).then(available => {
      if (!cancelled) setIsAgentAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, [savedConfigs]);

  React.useEffect(() => {
    if (hasAnyValidConfig && hasShownPopover) {
      const currentConf = pluginStore.get() || {};
      pluginStore.update({
        ...currentConf,
        configPopoverShown: false,
      });
    }
  }, [hasAnyValidConfig, hasShownPopover]);

  // Show popover only if no valid config AND no Holmes agent
  React.useEffect(() => {
    if (!hasAnyValidConfig && !hasShownPopover && !pluginState.isUIPanelOpen && !isAgentAvailable) {
      const timer = setTimeout(() => {
        setShowPopover(true);
      }, 500);
      return () => clearTimeout(timer);
    } else {
      setShowPopover(false);
    }
  }, [hasAnyValidConfig, hasShownPopover, pluginState.isUIPanelOpen, isAgentAvailable]);

  const handleClosePopover = () => {
    setShowPopover(false);
    const currentConf = pluginStore.get() || {};
    pluginStore.update({
      ...currentConf,
      configPopoverShown: true,
    });
  };

  const handleConfigureClick = () => {
    handleClosePopover();
    history.push(getSettingsURL());
  };

  // Don't render the app bar button if preview is not enabled
  const previewEnabled = savedConfigs?.previewEnabled ?? true;
  if (!previewEnabled) {
    return null;
  }

  return (
    <AiUiI18nProvider i18n={i18n}>
      <AIAssistantToggle
        isOpen={pluginState.isUIPanelOpen}
        onToggle={() => pluginState.setIsUIPanelOpen(!pluginState.isUIPanelOpen)}
        showConfigPrompt={showPopover}
        onDismissPrompt={handleClosePopover}
        onConfigure={handleConfigureClick}
        icon={AI_ASSISTANT_ICON}
        iconColor={iconColor}
        tooltipTitle={t('AI Assistant')}
      />
    </AiUiI18nProvider>
  );
}
