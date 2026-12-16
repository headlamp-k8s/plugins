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
import { getExternalProxyEndpoint } from './externalProxy';

const originalUserAgent = window.navigator.userAgent;
const originalProcess = (window as unknown as Record<string, unknown>).process;

function setUserAgent(value: string) {
  Object.defineProperty(window.navigator, 'userAgent', {
    value,
    configurable: true,
  });
}

describe('getExternalProxyEndpoint', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).headlampBackendPort;
    delete (window as unknown as Record<string, unknown>).headlampBaseUrl;
    delete (window as unknown as Record<string, unknown>).ddClient;
    (window as unknown as Record<string, unknown>).process = originalProcess;
    setUserAgent(originalUserAgent);
  });

  it('uses localhost:4466 in Electron by default', () => {
    setUserAgent('Mozilla/5.0 Electron/28.0');
    expect(getExternalProxyEndpoint()).toBe('http://localhost:4466/externalproxy');
  });

  it('uses window.headlampBackendPort in Electron when set', () => {
    setUserAgent('Mozilla/5.0 Electron/28.0');
    (window as unknown as { headlampBackendPort: number }).headlampBackendPort = 5000;
    expect(getExternalProxyEndpoint()).toBe('http://localhost:5000/externalproxy');
  });

  it('uses localhost:64446 in Docker Desktop', () => {
    (window as unknown as { ddClient: unknown }).ddClient = {};
    expect(getExternalProxyEndpoint()).toBe('http://localhost:64446/externalproxy');
  });

  it('uses same-origin in production browser', () => {
    expect(getExternalProxyEndpoint()).toBe(`${window.location.origin}/externalproxy`);
  });

  it('prefixes window.headlampBaseUrl in production browser', () => {
    (window as unknown as { headlampBaseUrl: string }).headlampBaseUrl = '/headlamp';
    expect(getExternalProxyEndpoint()).toBe(`${window.location.origin}/headlamp/externalproxy`);
  });

  it('ignores headlampBaseUrl values that mean root', () => {
    (window as unknown as { headlampBaseUrl: string }).headlampBaseUrl = '/';
    expect(getExternalProxyEndpoint()).toBe(`${window.location.origin}/externalproxy`);
  });

  it('normalizes headlampBaseUrl without a leading slash', () => {
    (window as unknown as { headlampBaseUrl: string }).headlampBaseUrl = 'headlamp';
    expect(getExternalProxyEndpoint()).toBe(`${window.location.origin}/headlamp/externalproxy`);
  });

  it('normalizes headlampBaseUrl with a trailing slash', () => {
    (window as unknown as { headlampBaseUrl: string }).headlampBaseUrl = '/headlamp/';
    expect(getExternalProxyEndpoint()).toBe(`${window.location.origin}/headlamp/externalproxy`);
  });
});
