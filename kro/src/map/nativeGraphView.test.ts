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

import { afterEach, describe, expect, it } from 'vitest';
import { getNativeGraphView } from './nativeGraphView';

function setPluginLib(value: unknown) {
  (window as any).pluginLib = value;
}

afterEach(() => {
  delete (window as any).pluginLib;
});

describe('getNativeGraphView', () => {
  it('returns null when the host has no pluginLib at all', () => {
    expect(getNativeGraphView()).toBeNull();
  });

  it('returns null on released Headlamp without the ResourceMap export', () => {
    setPluginLib({ K8s: {}, CommonComponents: {} });
    expect(getNativeGraphView()).toBeNull();
  });

  it('returns null when GraphView is missing or not renderable', () => {
    setPluginLib({ ResourceMap: {} });
    expect(getNativeGraphView()).toBeNull();
    setPluginLib({ ResourceMap: { GraphView: 'not-a-component' } });
    expect(getNativeGraphView()).toBeNull();
    setPluginLib({ ResourceMap: { GraphView: null } });
    expect(getNativeGraphView()).toBeNull();
  });

  it('fails closed on objects that are not renderable components', () => {
    // A bare object would reach React and throw "Element type is invalid";
    // detection must reject it so the fallback renderer is used instead.
    setPluginLib({ ResourceMap: { GraphView: {} } });
    expect(getNativeGraphView()).toBeNull();
    setPluginLib({ ResourceMap: { GraphView: { some: 'module-value' } } });
    expect(getNativeGraphView()).toBeNull();
    setPluginLib({ ResourceMap: { GraphView: { $$typeof: Symbol.for('react.element') } } });
    expect(getNativeGraphView()).toBeNull();
  });

  it('returns a plain function component (the actual upstream shape)', () => {
    const GraphView = () => null;
    setPluginLib({ ResourceMap: { GraphView } });
    expect(getNativeGraphView()).toBe(GraphView);
  });

  it('returns recognized exotic components (lazy, memo, forwardRef)', () => {
    for (const tag of ['react.lazy', 'react.memo', 'react.forward_ref']) {
      const Exotic = { $$typeof: Symbol.for(tag) };
      setPluginLib({ ResourceMap: { GraphView: Exotic } });
      expect(getNativeGraphView()).toBe(Exotic);
    }
  });
});
