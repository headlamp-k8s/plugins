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
import { DetailsGrid, Loader } from '@kinvolk/headlamp-plugin/lib/components/common';
import { useMemo } from 'react';
import { useParams } from 'react-router';
import { MachineDrainRule } from '../../resources/machinedrainrule';
import { useCapiApiVersion } from '../../utils/capiVersion';

interface MachineDrainRuleNode {
  kubeObject: MachineDrainRule;
}

/**
 * Main detail view for a MachineDrainRule resource.
 * @see https://cluster-api.sigs.k8s.io/tasks/experimental-features/managed-drain.html
 *
 * @param props - Component properties including optional node from a list.
 */
export function MachineDrainRuleDetail({ node }: { node?: MachineDrainRuleNode }) {
  const { t } = useTranslation();
  const { name: nameParam, namespace: namespaceParam } = useParams<{
    name: string;
    namespace: string;
  }>();

  const crName = nameParam || node?.kubeObject?.metadata?.name;
  const namespace = namespaceParam || node?.kubeObject?.metadata?.namespace;

  if (!crName) return null;

  const apiVersion = useCapiApiVersion(MachineDrainRule.crdName, 'v1beta1');

  const VersionedMachineDrainRule = useMemo(
    () => (apiVersion ? MachineDrainRule.withApiVersion(apiVersion) : MachineDrainRule),
    [apiVersion]
  );

  if (!apiVersion) return <Loader title={t('Detecting MachineDrainRule version')} />;

  return (
    <>
      <DetailsGrid
        resourceType={VersionedMachineDrainRule}
        withEvents
        name={crName}
        namespace={namespace}
      />
    </>
  );
}
