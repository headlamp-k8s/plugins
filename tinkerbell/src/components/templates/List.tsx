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
  type ColumnType,
  ResourceListView,
  type ResourceTableColumn,
} from '@kinvolk/headlamp-plugin/lib/components/common';
import { Template } from '../../resources/template';
import { fallback } from '../common/listHelpers';

/**
 * Counts top-level task steps from a Tinkerbell template body.
 *
 * @param data - Template YAML text stored in `spec.data`.
 * @returns The number of top-level tasks, or undefined when tasks are absent.
 */
function countTemplateSteps(data: string | undefined): number | undefined {
  if (!data) {
    return undefined;
  }

  const lines = data.split('\n');
  const tasksIndex = lines.findIndex(line => /^\s*tasks:\s*$/.test(line));
  if (tasksIndex === -1) {
    return undefined;
  }

  const tasksIndent = lines[tasksIndex].search(/\S/);
  const taskNameIndents: number[] = [];

  for (const line of lines.slice(tasksIndex + 1)) {
    if (!line.trim()) {
      continue;
    }

    const indent = line.search(/\S/);
    if (indent <= tasksIndent) {
      break;
    }

    if (/^\s*-\s+name:/.test(line)) {
      taskNameIndents.push(indent);
    }
  }

  const topLevelTaskIndent = Math.min(...taskNameIndents);
  return taskNameIndents.filter(indent => indent === topLevelTaskIndent).length;
}

/**
 * Renders the Tinkerbell Template list view.
 */
export function TemplateList() {
  const columns: (ColumnType | ResourceTableColumn<Template>)[] = [
    'name',
    'namespace',
    {
      id: 'tasks',
      label: 'Tasks',
      getValue: item => fallback(countTemplateSteps(item.data)),
    },
    'age',
  ];

  return (
    <ResourceListView
      title="Templates"
      resourceClass={Template}
      columns={columns}
      reflectInURL="tinkerbell-templates"
      id="tinkerbell-templates"
    />
  );
}
