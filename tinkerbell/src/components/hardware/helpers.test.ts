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

import type { Hardware } from '../../resources/hardware';
import { EMPTY_VALUE } from '../common/listHelpers';
import { getHardwareAgentID } from './helpers';

function makeHardware(spec?: Hardware['spec']): Hardware {
  return { spec } as Hardware;
}

describe('getHardwareAgentID', () => {
  it('prefers spec.agentID when present', () => {
    const hardware = makeHardware({
      agentID: 'agent-123',
      metadata: { instance: { id: 'instance-456' } },
      interfaces: [{ dhcp: { mac: 'aa:bb:cc:dd:ee:ff' } }],
    });

    expect(getHardwareAgentID(hardware)).toBe('agent-123');
  });

  it('falls back to spec.metadata.instance.id when agentID is missing or empty', () => {
    const hardware = makeHardware({
      agentID: '',
      metadata: { instance: { id: 'instance-456' } },
      interfaces: [{ dhcp: { mac: 'aa:bb:cc:dd:ee:ff' } }],
    });

    expect(getHardwareAgentID(hardware)).toBe('instance-456');
  });

  it('falls back to the first interface MAC address', () => {
    const hardware = makeHardware({
      interfaces: [{ dhcp: { mac: 'aa:bb:cc:dd:ee:ff' } }],
    });

    expect(getHardwareAgentID(hardware)).toBe('aa:bb:cc:dd:ee:ff');
  });

  it('returns EMPTY_VALUE when no identifier is available', () => {
    expect(getHardwareAgentID(makeHardware(undefined))).toBe(EMPTY_VALUE);
    expect(getHardwareAgentID(makeHardware({ interfaces: [] }))).toBe(EMPTY_VALUE);
  });
});
