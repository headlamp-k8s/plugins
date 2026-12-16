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

import { readyChipProps } from './readyChip';

describe('readyChipProps', () => {
  it('renders Ready/success when status is True', () => {
    expect(readyChipProps('True')).toEqual({ label: 'Ready', color: 'success' });
  });

  it('renders Unknown/default when status is the literal string Unknown', () => {
    expect(readyChipProps('Unknown')).toEqual({ label: 'Unknown', color: 'default' });
  });

  it('renders Unknown/default when no condition has been reported', () => {
    expect(readyChipProps(undefined)).toEqual({ label: 'Unknown', color: 'default' });
    expect(readyChipProps(null)).toEqual({ label: 'Unknown', color: 'default' });
  });

  it('renders Not Ready/warning when status is False', () => {
    expect(readyChipProps('False')).toEqual({ label: 'Not Ready', color: 'warning' });
  });

  it('falls back to Not Ready for any unexpected non-True non-Unknown status', () => {
    expect(readyChipProps('Reconciling')).toEqual({ label: 'Not Ready', color: 'warning' });
  });
});
