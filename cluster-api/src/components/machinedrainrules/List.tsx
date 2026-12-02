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

import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { Loader, ResourceListView } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { MachineDrainRule } from '../../resources/machinedrainrule';
import { useCapiApiVersion } from '../../utils/capiVersion';

interface MachineDrainRulesListWithDataProps {
  MachineDrainRuleClass: typeof MachineDrainRule;
}

/**
 * Data-fetching wrapper for the machine drain rule list.
 *
 * @param props - Component properties.
 * @param props.MachineDrainRuleClass - The MachineDrainRule resource class bound to a specific API version.
 */
function MachineDrainRulesListWithData({
  MachineDrainRuleClass,
}: MachineDrainRulesListWithDataProps) {
  const { t } = useTranslation();
  return (
    <ResourceListView
      title={t('Machine Drain Rules')}
      resourceClass={MachineDrainRuleClass}
      columns={[
        'name',
        'namespace',
        {
          id: 'behavior',
          label: t('Behavior'),
          getValue: mdr => mdr.spec.drain.behavior,
        },
        {
          id: 'order',
          label: t('Order'),
          getValue: mdr => mdr.spec.drain.order,
        },
        'age',
      ]}
    />
  );
}

/**
 * Main entry point for the MachineDrainRules list view.
 * Detects the CAPI version and renders the list with the correct resource class.
 */
export function MachineDrainRulesList() {
  const { t } = useTranslation();
  const version = useCapiApiVersion(MachineDrainRule.crdName, 'v1beta1');
  const VersionedMachineDrainRule = useMemo(
    () => (version ? MachineDrainRule.withApiVersion(version) : MachineDrainRule),
    [version]
  );
  if (!version) return <Loader title={t('Detecting MachineDrainRule version')} />;
  return <MachineDrainRulesListWithData MachineDrainRuleClass={VersionedMachineDrainRule} />;
}
