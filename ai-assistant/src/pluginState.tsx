/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {
  SavedConfigurations,
  StoredProviderConfig,
} from '@headlamp-k8s/ai-common/providers/savedConfigs';
import type { BuiltinSkillSourceState } from '@headlamp-k8s/ai-common/skills/builtinSources';
import type { SkillsConfig } from '@headlamp-k8s/ai-common/skills/config';
import {
  getAllAvailableToolsIncludingMCP as discoverAllAvailableToolsIncludingMCP,
  getEnabledToolIdsIncludingMCP as discoverEnabledToolIdsIncludingMCP,
  initializeToolsState as discoverInitialToolsState,
  isMCPTool as discoverMCPTool,
  type MCPToolCatalogLoader,
} from '@headlamp-k8s/ai-common/tools/catalog/discoverTools';
import type { DeveloperOptionsConfig } from '@headlamp-k8s/ai-ui/components/settings/DeveloperSettings';
import type { MCPConfig } from '@headlamp-k8s/ai-ui/components/settings/MCPSettings';
import { ConfigStore, K8s } from '@kinvolk/headlamp-plugin/lib';
import type {
  EventListEvent,
  ResourceDetailsViewLoadedEvent,
  ResourceListViewLoadedEvent,
} from '@kinvolk/headlamp-plugin/lib/plugin/registry';
import React from 'react';
import { useSelector } from 'react-redux';
import { useBetween } from 'use-between';
import { getEffectivePluginConfig, hasSchemaSettingsAPI, PLUGIN_NAME } from './settings';

export { PLUGIN_NAME } from './settings';
export const getSettingsURL = () => `/settings/plugins/${encodeURIComponent(PLUGIN_NAME)}`;

const loadMCPToolsConfig: MCPToolCatalogLoader = async () => {
  if (typeof window === 'undefined' || !window.desktopApi?.mcp) return { success: false };
  return window.desktopApi.mcp.getToolsConfig();
};

export function getAllAvailableToolsIncludingMCP() {
  return discoverAllAvailableToolsIncludingMCP(loadMCPToolsConfig);
}

export function getEnabledToolIdsIncludingMCP(pluginSettings: unknown) {
  return discoverEnabledToolIdsIncludingMCP(pluginSettings, loadMCPToolsConfig);
}

export function isMCPTool(toolName: string) {
  return discoverMCPTool(toolName, loadMCPToolsConfig);
}

export function initializeToolsState(pluginSettings: unknown) {
  return discoverInitialToolsState(pluginSettings, loadMCPToolsConfig);
}

//@todo: In index.tsx the setEvent uses things from event.data into the root of the event.
//       Why does it do this? Maybe it can just use event.data as is?
//       This would simplify things and avoid copying and casts/type gymnastics.

//@todo: Can we have these names be the same? It's confusing having three names.
//      EventListEvent, OBJECT_EVENTS and headlamp.object-events

// @todo: We can't just do something like this...
//   because these types actually copy from "data" to top level... and add other fields.
// type HeadlampEventPayload =
//   | {
//       type: 'headlamp.home-page-loaded';
//       clusters: any;
//       errors: any;
//     }
//   | EventListEvent
//   | ResourceDetailsViewLoadedEvent
//   | ResourceListViewLoadedEvent;
/**
 * Event fired when a resource is loaded in the details view.
 */
// export interface ResourceDetailsViewLoadedEvent {
//     type: HeadlampEventType.DETAILS_VIEW;
//     data: {
//         /** The resource that was loaded. */
//         resource: KubeObject;
//         /** The error, if an error has occurred */
//         error?: Error;
//     };
// }
// /**
//  * Event fired when a list view is loaded for a resource.
//  */
// export interface ResourceListViewLoadedEvent {
//     type: HeadlampEventType.LIST_VIEW;
//     data: {
//         /** The list of resources that were loaded. */
//         resources: KubeObject[];
//         /** The kind of resource that was loaded. */
//         resourceKind: string;
//         /** The error, if an error has occurred */
//         error?: Error;
//     };
// }
// /**
//  * Event fired when kubernetes events are loaded (for a resource or not).
//  */
// export interface EventListEvent {
//     type: HeadlampEventType.OBJECT_EVENTS;
//     data: {
//         /** The resource for which the events were loaded. */
//         resource?: KubeObject;
//         /** The list of events that were loaded. */
//         events: Event[];
//     };
// }

// interface HeadlampEvent {
//   type?: string;
//   title?: string;
//   resource?: any;
//   items?: any[];
//   resources?: any[];
//   resourceKind?: string;
//   errors?: any[];
//   objectEvent?: {
//     events?: any[];
//   };
// }

/**
 * Headlamp project shape, mirrored locally because @kinvolk/headlamp-plugin
 * does not export the project event types.
 */
export interface ProjectSummary {
  /** Project identifier, also used as its display name. */
  id: string;
  /** Namespaces that belong to the project. */
  namespaces: string[];
  /** Clusters the project spans. */
  clusters: string[];
}

export type HeadlampEventPayload =
  | {
      type: 'headlamp.home-page-loaded';
      title?: string;
      items?: any[];
      clusters: any;
      errors: any;
      resource?: EventListEvent['data']['resource'];
      resources?: any;
      resourceKind?: string;
      objectEvent?: any;
    }
  | {
      type: 'headlamp.project-list-view';
      title?: string;
      items?: any[];
      projects: ProjectSummary[];
      resource?: any;
      resources?: any;
      resourceKind?: string;
      objectEvent?: any;
    }
  | {
      type:
        | 'headlamp.project-details-view'
        | 'headlamp.project-details-tab-change'
        | 'headlamp.create-project'
        | 'headlamp.delete-project';
      title?: string;
      items?: any[];
      project: ProjectSummary;
      /** Selected tab in the project details view. */
      projectTab?: string;
      /** Tab that was selected before the current one. */
      previousProjectTab?: string;
      /** Whether project namespaces were deleted along with the project. */
      deleteNamespaces?: boolean;
      resource?: any;
      resources?: any;
      resourceKind?: string;
      objectEvent?: any;
    }
  | {
      type: EventListEvent['type'];
      title?: string;
      items?: any[];
      objectEvent: EventListEvent['data'];
      resource?: EventListEvent['data']['resource'];
      resources: any;
      // resourceKind: EventListEvent['data']['resourceKind'];
      resourceKind: string;
    }
  | {
      type: ResourceDetailsViewLoadedEvent['type'];
      title: string;
      items?: any[];
      resource: ResourceDetailsViewLoadedEvent['data']['resource'];
      resources: any;
      resourceKind: string;
      // resourceKind: ResourceDetailsViewLoadedEvent['data']['resourceKind'];
      objectEvent?: ResourceDetailsViewLoadedEvent['data'];
    }
  | {
      type: ResourceListViewLoadedEvent['type'];
      title?: string;
      items?: any[];
      //@todo: "resource" is not set in index.tsx with setEvent. Is this a bug?
      resource: any;
      resources: ResourceListViewLoadedEvent['data']['resources'];
      resourceKind: ResourceListViewLoadedEvent['data']['resourceKind'];
      objectEvent?: ResourceListViewLoadedEvent['data'];
    };

/** Persistent configuration state for the AI assistant plugin. */
export interface PluginConfig extends SavedConfigurations {
  /** Is the AI Assistant UI panel open? */
  isUIPanelOpen?: boolean;
  /** Is the config popover shown? */
  configPopoverShown?: boolean;
  /** Saved provider configurations */
  savedProviders?: StoredProviderConfig[];
  /** Currently active provider configuration */
  activeProvider?: StoredProviderConfig;
  /** Is the plugin in test mode? */
  testMode?: boolean;
  /** Latest Headlamp event payload */
  event?: HeadlampEventPayload | null; //@todo: should this be HeadlampEventPayload?
  /** Enabled tool IDs - can be either array of tool IDs or map of tool ID to enabled state */
  enabledTools?: string[] | Record<string, boolean>;
  /** MCP configuration */
  mcpConfig?: MCPConfig;
  /** Skills configuration */
  skills?: SkillsConfig;
  /** Definitions last written for host-provided built-in skill sources, keyed by identity. */
  seededBuiltinSkillSources?: BuiltinSkillSourceState;
  /** Is the AI Assistant preview enabled? Disabled by default. */
  previewEnabled?: boolean;
  /** Is scheduled proactive diagnosis enabled? Disabled by default. */
  proactiveDiagnosisEnabled?: boolean;
  /**
   * Provider IDs the user has explicitly dismissed during auto-detection.
   * Detection still runs each session but skips these provider types so
   * the dialog only surfaces genuinely new providers.
   */
  autoDetectDismissedProviders?: string[];

  /** HolmesGPT Kubernetes Service settings (used by the Holmes agent mode) */
  holmesNamespace?: string; // default: "default"
  holmesServiceName?: string; // default: "holmesgpt-holmes"
  holmesPort?: number; // default: 80

  /** Developer options for mock/fake implementations. */
  devOptions?: DeveloperOptionsConfig;
}

export const pluginStore = new ConfigStore<PluginConfig>(PLUGIN_NAME);
export const useStoredPluginConfig = pluginStore.useConfig();

/** Read persisted state with schema-validated administrator and cluster values overlaid. */
export const usePluginConfig = () => {
  const config = useStoredPluginConfig();
  const cluster = K8s.useCluster();
  const adminSettings = useSelector((state: any) => state.adminSettings);
  return React.useMemo(
    () => getEffectivePluginConfig(config, cluster),
    [adminSettings, cluster, config]
  );
};

function usePluginSettings() {
  const [event, setEvent] = React.useState<HeadlampEventPayload | null>(null);
  // Add states to track providers and active provider
  const [savedProviders, setSavedProviders] = React.useState<StoredProviderConfig[]>([]);
  const [activeProvider, setActiveProvider] = React.useState<StoredProviderConfig | null>(null);

  // Get the current configuration
  const conf = pluginStore.get();

  // Add state to control UI panel visibility - always start closed (don't restore from storage)
  const [isUIPanelOpen, setIsUIPanelOpenState] = React.useState(false);

  // Add state for enabled tools - will be initialized properly using initializeToolsState
  const [enabledTools, setEnabledToolsState] = React.useState<string[]>([]);
  const [toolsInitialized, setToolsInitialized] = React.useState(false);

  // Initialize tools state properly on first load
  React.useEffect(() => {
    if (!toolsInitialized) {
      const effectiveConf = getEffectivePluginConfig(conf);
      initializeToolsState(effectiveConf)
        .then(initializedTools => {
          setEnabledToolsState(initializedTools);
          setToolsInitialized(true);

          // If this is the first time and we have tools to save, save them
          if (!hasSchemaSettingsAPI() && !conf?.enabledTools && initializedTools.length > 0) {
            const currentConf = pluginStore.get() || {};
            pluginStore.update({
              ...currentConf,
              enabledTools: initializedTools,
            });
          }
        })
        .catch(error => {
          console.error('Failed to initialize tools state:', error);
          // Fallback to existing behavior - convert to string[] if needed
          const fallbackTools = conf?.enabledTools ?? [];
          const toolsArray = Array.isArray(fallbackTools)
            ? fallbackTools
            : Object.keys(fallbackTools).filter(key => fallbackTools[key]);
          setEnabledToolsState(toolsArray);
          setToolsInitialized(true);
        });
    }
  }, [conf, toolsInitialized]);

  // Wrap setIsUIPanelOpen to update React state (panel state is not persisted — always starts closed)
  const setIsUIPanelOpen = (isOpen: boolean) => {
    setIsUIPanelOpenState(isOpen);
  };

  // Wrap setEnabledTools to also update the stored configuration
  const setEnabledTools = async (tools: string[]) => {
    setEnabledToolsState(tools);

    // Save the tools configuration with explicit enabled/disabled states
    const currentConf = pluginStore.get() || {};

    // Get all available tools (built-in + MCP) and create explicit enabled/disabled map
    const allTools = await getAllAvailableToolsIncludingMCP();
    const enabledToolsMap: Record<string, boolean> = {};

    allTools.forEach(tool => {
      enabledToolsMap[tool.id] = tools.includes(tool.id);
    });

    // Get the list of enabled tool IDs based on the map
    const enabledToolIds = tools.filter(toolId => enabledToolsMap[toolId]);

    pluginStore.update({
      ...currentConf,
      enabledTools: enabledToolIds,
    });
  };

  return {
    event,
    setEvent,
    savedProviders,
    setSavedProviders,
    activeProvider,
    setActiveProvider,
    isUIPanelOpen,
    setIsUIPanelOpen,
    enabledTools,
    setEnabledTools,
    toolsInitialized,
  };
}

export const useGlobalState = () => useBetween(usePluginSettings);

// Export tool configuration utilities
export {
  getAllAvailableTools,
  isBuiltInTool,
} from '@headlamp-k8s/ai-common/tools/catalog/toolDefinitions';
export { parseMCPToolName } from '@headlamp-k8s/ai-common/mcp/tools/toolName';
export { isToolEnabled, toggleTool } from '@headlamp-k8s/ai-common/tools/settings/enabledTools';
