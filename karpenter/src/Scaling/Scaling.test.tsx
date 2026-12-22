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

import { render } from '@testing-library/react';
import { ScalingDetailView } from './Details';
import { NodeClaimList } from './List';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({}),
}));

vi.mock('../common/EventList', () => ({
  default: () => null,
}));

/** A NodeClaim as the API returns it before conditions are reported, without labels. */
const freshNodeClaim = {
  jsonData: {
    metadata: { name: 'default-abcde', uid: '1234' },
    spec: {},
    status: {},
  },
};

const readyNodeClaim = {
  jsonData: {
    metadata: {
      name: 'default-fghij',
      labels: {
        'node.kubernetes.io/instance-type': 'm5.large',
        'topology.kubernetes.io/zone': 'us-west-2a',
        'karpenter.sh/capacity-type': 'spot',
      },
    },
    spec: {},
    status: {
      conditions: [
        { type: 'Launched', status: 'True', reason: 'Launched' },
        { type: 'Ready', status: 'True', reason: 'Ready' },
      ],
    },
  },
};

function listColumn(id: string) {
  const element = NodeClaimList();
  return element.props.columns.find((column: string | { id: string }) =>
    typeof column === 'string' ? false : column.id === id
  );
}

function renderCell(id: string, item: any) {
  return render(<div>{listColumn(id).render(item)}</div>).container.textContent;
}

function detailRows(item: any) {
  const element = ScalingDetailView({ name: 'default-abcde' });
  const rows = element.props.extraInfo(item);
  return Object.fromEntries(
    rows
      .filter((row: { name: string }) => row.name !== 'NodePool')
      .map((row: { name: string; value: any }) => [
        row.name,
        render(<div>{row.value}</div>).container.textContent,
      ])
  );
}

describe('NodeClaimList', () => {
  it('renders a NodeClaim without conditions or labels', () => {
    expect(renderCell('status', freshNodeClaim)).toBe('-');
    expect(renderCell('instance-type', freshNodeClaim)).toBe('-');
    expect(renderCell('zone', freshNodeClaim)).toBe('-');
  });

  it('gets sort values for a NodeClaim without labels', () => {
    expect(listColumn('instance-type').getValue(freshNodeClaim)).toBeUndefined();
    expect(listColumn('zone').getValue(freshNodeClaim)).toBeUndefined();
  });

  it('renders the last condition reason and labels', () => {
    expect(renderCell('status', readyNodeClaim)).toBe('Ready');
    expect(renderCell('instance-type', readyNodeClaim)).toBe('m5.large');
    expect(renderCell('zone', readyNodeClaim)).toBe('us-west-2a');
  });
});

describe('ScalingDetailView', () => {
  it('renders a NodeClaim without conditions or labels', () => {
    const rows = detailRows(freshNodeClaim);
    expect(rows['Status']).toBe('-');
    expect(rows['Instance Type']).toBe('-');
    expect(rows['Capacity Type']).toBe('-');
  });

  it('renders the last condition reason and labels', () => {
    const rows = detailRows(readyNodeClaim);
    expect(rows['Status']).toBe('Ready');
    expect(rows['Instance Type']).toBe('m5.large');
    expect(rows['Capacity Type']).toBe('spot');
  });
});
