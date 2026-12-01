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

import { SectionBox, SimpleTable } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import type { ConditionRequirement } from '../../resources';

/**
 * Props for the RuleConditionsTable component.
 */
export interface RuleConditionsTableProps {
  /** List of condition requirements defined in the rule specification. */
  conditions?: ConditionRequirement[];
}

/**
 * Renders a structured Headlamp SimpleTable displaying required condition types,
 * expected status values ('True', 'False', 'Unknown'), and default fallback behaviors.
 *
 * @param props - Component props containing the list of condition requirements.
 * @returns Rendered SectionBox wrapping the conditions table.
 */
export default function RuleConditionsTable({ conditions = [] }: RuleConditionsTableProps) {
  return (
    <SectionBox title="Conditions to Evaluate">
      <SimpleTable
        columns={[
          { label: 'Condition Type', getter: (c: ConditionRequirement) => c.type },
          {
            label: 'Required Status',
            getter: (c: ConditionRequirement) => c.requiredStatus,
          },
          {
            label: 'Default Status',
            getter: (c: ConditionRequirement) => c.defaultStatus || 'Unknown',
          },
        ]}
        data={conditions}
        emptyMessage="No conditions defined."
      />
    </SectionBox>
  );
}
