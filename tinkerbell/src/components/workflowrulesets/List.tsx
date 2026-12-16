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
import { WorkflowRuleSet } from '../../resources/workflowRuleSet';
import { fallback } from '../common/listHelpers';

/**
 * Gets the template reference from WorkflowRuleSet workflow config.
 *
 * @param item - WorkflowRuleSet resource to inspect.
 * @returns Template reference/name when present.
 */
function getTemplateRef(item: WorkflowRuleSet): string {
  const workflow = item.spec?.workflow;
  const template = workflow?.template ?? workflow?.templateRef ?? workflow?.ref;

  if (typeof template === 'string') {
    return fallback(template);
  }

  return fallback(template?.ref ?? template?.name ?? workflow?.templateName);
}

/**
 * Renders the Tinkerbell WorkflowRuleSet list view.
 */
export function WorkflowRuleSetList() {
  const columns: (ColumnType | ResourceTableColumn<WorkflowRuleSet>)[] = [
    'name',
    'namespace',
    {
      id: 'rules',
      label: 'Rules',
      getValue: item => fallback(item.spec?.rules?.length),
    },
    {
      id: 'template',
      label: 'Template',
      getValue: item => getTemplateRef(item),
    },
    'age',
  ];

  return (
    <ResourceListView
      title="WorkflowRuleSets"
      resourceClass={WorkflowRuleSet}
      columns={columns}
      reflectInURL="tinkerbell-workflow-rulesets"
      id="tinkerbell-workflow-rulesets"
    />
  );
}
