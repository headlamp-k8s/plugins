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
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Metal3Clusters } from './List';

const capturedResourceClasses: unknown[] = [];

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  ResourceListView: (props: { resourceClass: unknown }) => {
    capturedResourceClasses.push(props.resourceClass);
    return <div data-testid="resource-list-view" />;
  },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  StatusLabel: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/lib/k8s/crd', () => ({
  makeCustomResourceClass: () => class MockCustomResource {},
}));

vi.mock('../common/CRDGuard', () => ({
  CRDGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('Metal3Clusters', () => {
  it('passes a referentially stable resourceClass across re-renders', () => {
    capturedResourceClasses.length = 0;
    const { rerender } = render(<Metal3Clusters />);
    rerender(<Metal3Clusters />);

    expect(capturedResourceClasses).toHaveLength(2);
    expect(capturedResourceClasses[0]).toBe(capturedResourceClasses[1]);
  });
});
