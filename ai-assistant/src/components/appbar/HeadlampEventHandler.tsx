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

import { registerHeadlampEventCallback } from '@kinvolk/headlamp-plugin/lib';
import { useEffect, useRef } from 'react';
import type { HeadlampEventPayload, ProjectSummary } from '../../pluginState';
import { useGlobalState } from '../../pluginState';

const HEADLAMP_EVENT_TYPE = {
  DETAILS_VIEW: 'headlamp.details-view',
  LIST_VIEW: 'headlamp.list-view',
  OBJECT_EVENTS: 'headlamp.object-events',
  PROJECT_LIST_VIEW: 'headlamp.project-list-view',
  PROJECT_DETAILS_VIEW: 'headlamp.project-details-view',
  PROJECT_DETAILS_TAB_CHANGE: 'headlamp.project-details-tab-change',
  CREATE_PROJECT: 'headlamp.create-project',
  DELETE_PROJECT: 'headlamp.delete-project',
} as const;

type HeadlampEventCallback = Parameters<typeof registerHeadlampEventCallback>[0];

const headlampEventSubscribers = new Set<HeadlampEventCallback>();
let isHeadlampEventDispatcherRegistered = false;

function subscribeToHeadlampEvents(callback: HeadlampEventCallback): () => void {
  headlampEventSubscribers.add(callback);

  if (!isHeadlampEventDispatcherRegistered) {
    registerHeadlampEventCallback(event => {
      for (const subscriber of [...headlampEventSubscribers]) {
        try {
          subscriber(event);
        } catch (error) {
          console.error('Failed to handle Headlamp event:', error);
        }
      }
    });
    isHeadlampEventDispatcherRegistered = true;
  }

  return () => {
    headlampEventSubscribers.delete(callback);
  };
}

/** Tab labels can be React nodes, so fall back to the serializable tab id. */
function projectTabName(tab: unknown): string | undefined {
  const { id, label } = (tab ?? {}) as { id?: string; label?: unknown };
  return typeof label === 'string' ? label : id;
}

function projectTitle(project: ProjectSummary | undefined): string {
  return project?.id ? `Project: ${project.id}` : 'Project';
}

/**
 * Headless component that registers Headlamp event callbacks.
 *
 * Listens for page-level navigation events (home page loaded, object events,
 * details view, list view, and the project list/details/tab-change and
 * create/delete events) and mirrors them into the plugin's global state so the
 * AI Assistant can generate context-aware prompts.
 *
 * This component renders nothing (`null`); it exists solely for its side
 * effects.
 */
export default function HeadlampEventHandler() {
  const _pluginState = useGlobalState();
  const pluginStateRef = useRef(_pluginState);
  pluginStateRef.current = _pluginState;

  useEffect(() => {
    return subscribeToHeadlampEvents(event => {
      const pluginState = pluginStateRef.current;
      // Headlamp's event.data type does not expose all fields present at runtime.
      // Cast once here rather than scattering per-field `as any` assertions.
      const data = (event.data ?? {}) as Record<string, unknown>;
      const prev = (pluginState?.event ?? {}) as Record<string, unknown>;

      if (event.type === 'headlamp.home-page-loaded') {
        pluginState.setEvent({
          ...pluginState.event,
          type: 'headlamp.home-page-loaded',
          clusters: data.clusters,
          errors: data.errors,
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.OBJECT_EVENTS) {
        pluginState.setEvent({
          ...pluginState.event,
          type: HEADLAMP_EVENT_TYPE.OBJECT_EVENTS,
          objectEvent: prev.objectEvent,
          resources: data.resources,
          resourceKind: data.resourceKind,
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.DETAILS_VIEW) {
        pluginState.setEvent({
          type: HEADLAMP_EVENT_TYPE.DETAILS_VIEW,
          title: data.title,
          resource: data.resource,
          objectEvent: prev.objectEvent,
          resources: data.resources,
          resourceKind: data.resourceKind,
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.LIST_VIEW) {
        pluginState.setEvent({
          type: HEADLAMP_EVENT_TYPE.LIST_VIEW,
          title: data.title,
          resources: data.resources,
          resourceKind: data.resourceKind,
          resource: data.resource,
          objectEvent: prev.objectEvent,
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.PROJECT_LIST_VIEW) {
        pluginState.setEvent({
          type: HEADLAMP_EVENT_TYPE.PROJECT_LIST_VIEW,
          title: 'Projects',
          projects: (data.projects ?? []) as ProjectSummary[],
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.PROJECT_DETAILS_VIEW) {
        const project = data.project as ProjectSummary | undefined;
        pluginState.setEvent({
          type: HEADLAMP_EVENT_TYPE.PROJECT_DETAILS_VIEW,
          title: projectTitle(project),
          project,
          resources: data.resources,
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.PROJECT_DETAILS_TAB_CHANGE) {
        const project = data.project as ProjectSummary | undefined;
        pluginState.setEvent({
          type: HEADLAMP_EVENT_TYPE.PROJECT_DETAILS_TAB_CHANGE,
          title: projectTitle(project),
          project,
          projectTab: projectTabName(data.tab),
          previousProjectTab: projectTabName(data.previousTab),
          resources: data.resources,
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.CREATE_PROJECT) {
        const project = data.project as ProjectSummary | undefined;
        pluginState.setEvent({
          type: HEADLAMP_EVENT_TYPE.CREATE_PROJECT,
          title: projectTitle(project),
          project,
        } as HeadlampEventPayload);
      }
      if (event.type === HEADLAMP_EVENT_TYPE.DELETE_PROJECT) {
        const project = data.project as ProjectSummary | undefined;
        pluginState.setEvent({
          type: HEADLAMP_EVENT_TYPE.DELETE_PROJECT,
          title: projectTitle(project),
          project,
          deleteNamespaces: data.deleteNamespaces as boolean | undefined,
        } as HeadlampEventPayload);
      }
    });
  }, []);

  return null;
}
