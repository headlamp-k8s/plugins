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
  DateLabel,
  DetailsGrid,
  Link,
  NameValueTable,
  SectionBox,
  SimpleTable,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { useParams } from 'react-router-dom';
import { HyperNodeMember, VolcanoHyperNode } from '../../resources/hypernode';
import { VolcanoTopologyInstallCheck } from '../common/CommonComponents';
import { getHyperNodeMemberDisplay } from './members';

/**
 * Builds the Members section for a HyperNode.
 *
 * @param hyperNode HyperNode shown in the details page.
 * @returns Section descriptor used by `DetailsGrid`.
 */
function getMembersSection(hyperNode: VolcanoHyperNode) {
  return {
    id: 'members',
    section: (
      <SectionBox title="Members">
        <SimpleTable
          data={hyperNode.members}
          emptyMessage="This HyperNode has no members."
          columns={[
            {
              label: 'Type',
              getter: (member: HyperNodeMember) => getHyperNodeMemberDisplay(member).type,
            },
            {
              label: 'Selector',
              getter: (member: HyperNodeMember) => getHyperNodeMemberDisplay(member).selectorKind,
            },
            {
              label: 'Value',
              getter: (member: HyperNodeMember) => {
                const { value, link } = getHyperNodeMemberDisplay(member);
                return link ? (
                  <Link
                    routeName={link.routeName}
                    params={link.params}
                    activeCluster={hyperNode.cluster}
                  >
                    {value}
                  </Link>
                ) : (
                  value
                );
              },
            },
          ]}
          showPagination={false}
        />
      </SectionBox>
    ),
  };
}

/**
 * Builds the Conditions section for a HyperNode.
 *
 * @param hyperNode HyperNode shown in the details page.
 * @returns Section descriptor used by `DetailsGrid`.
 */
function getConditionsSection(hyperNode: VolcanoHyperNode) {
  const conditions = hyperNode.status?.conditions ?? [];

  return {
    id: 'conditions',
    section: (
      <SectionBox title="Conditions">
        {conditions.length ? (
          conditions.map((condition, index) => (
            <NameValueTable
              key={`${condition.type}-${index}`}
              rows={[
                { name: 'Type', value: condition.type || '-' },
                { name: 'Status', value: condition.status || '-' },
                { name: 'Reason', value: condition.reason || '-' },
                { name: 'Message', value: condition.message || '-' },
                {
                  name: 'Last Transition',
                  value: condition.lastTransitionTime ? (
                    <DateLabel date={condition.lastTransitionTime} />
                  ) : (
                    '-'
                  ),
                },
              ]}
            />
          ))
        ) : (
          <NameValueTable rows={[{ name: 'Info', value: 'No conditions reported by Volcano.' }]} />
        )}
      </SectionBox>
    ),
  };
}

/**
 * Renders the Volcano HyperNode details page.
 *
 * @returns HyperNode details view with members, conditions and events.
 */
export default function HyperNodeDetail(props: { name?: string; cluster?: string }) {
  const params = useParams<{ name: string }>();
  const { name = params.name, cluster } = props;

  return (
    <VolcanoTopologyInstallCheck>
      <DetailsGrid
        resourceType={VolcanoHyperNode}
        name={name}
        cluster={cluster}
        withEvents
        extraInfo={(hyperNode: VolcanoHyperNode) =>
          hyperNode && [
            { name: 'Tier', value: hyperNode.tier },
            { name: 'Tier Name', value: hyperNode.tierName || '-' },
            { name: 'Node Count', value: hyperNode.nodeCount },
          ]
        }
        extraSections={(hyperNode: VolcanoHyperNode) =>
          hyperNode ? [getMembersSection(hyperNode), getConditionsSection(hyperNode)] : []
        }
      />
    </VolcanoTopologyInstallCheck>
  );
}
